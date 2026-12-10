// The platform dashboard in its own resource group (ADR 0008, ADR 0009), in the deploy shape of ADR 0010: this
// template declares the Azure resources, and dashboard/scripts/deploy.ts drives it (the image, the names).
//
// Two modes, because the deploy app of the release workflow is only Contributor of the group:
// - deployBase=true (the owner, `bun scripts/deploy.ts --base-only`): the registry, the identity and its AcrPull, the
//   log workspace, the Container Apps environment, the storage account, its file share and the environment storage.
//   The role assignment needs Owner (or User Access Administrator) of the group.
// - deployApp=true (each release): only the container app. The base resources are read as `existing`.
//
// The storage account allows a shared key: an SMB mount of Azure Files needs the account key. The file share has the
// SQLite file and the iroh key (made on the first start, so the dashboard's endpoint ID does not change).

param location string = resourceGroup().location
@description('The registry name: "platform<suffix>", where the suffix is the first 8 hex of sha256("<subscription>/<group>").')
param registryName string
@description('The storage account name: "platformst<suffix>".')
param storageName string
param identityName string = 'platform-id'
param environmentName string = 'platform-env'
param logsName string = 'platform-logs'
param shareName string = 'dashboard'
param appName string = 'platform-dashboard'

param deployBase bool = false
param deployApp bool = true
@description('The name of the AcrPull role assignment. Give the name of the live one (it was made by the old script with a random name); empty: a new guid.')
param acrPullAssignmentName string = ''

@description('The image tag: the release tag without "dashboard-", for example v0.1.1.')
param imageTag string = ''
param tenantId string
@description('The Entra app of the dashboard (dashboard/README.md, "First setup").')
param clientId string
@description('PLATFORM_REGISTRARS: JSON, app ID -> product (from registrars.json).')
param registrars string

var tags = { product: 'platform' }
var roleAcrPull = '7f951dda-4ed3-4680-a7ca-43fe172d538d'

// == Base resources

resource registryNew 'Microsoft.ContainerRegistry/registries@2023-07-01' = if (deployBase) {
  name: registryName
  location: location
  sku: { name: 'Basic' }
  properties: { adminUserEnabled: false }
}

resource identityNew 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = if (deployBase) {
  name: identityName
  location: location
}

resource acrPull 'Microsoft.Authorization/roleAssignments@2022-04-01' = if (deployBase) {
  name: empty(acrPullAssignmentName) ? guid(registryNew.id, identityName, roleAcrPull) : acrPullAssignmentName
  scope: registryNew
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', roleAcrPull)
    principalId: identityNew!.properties.principalId
    principalType: 'ServicePrincipal'
  }
}

resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = if (deployBase) {
  name: logsName
  location: location
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
  }
}

resource environmentNew 'Microsoft.App/managedEnvironments@2024-03-01' = if (deployBase) {
  name: environmentName
  location: location
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: logs!.properties.customerId
        sharedKey: logs!.listKeys().primarySharedKey
      }
    }
    workloadProfiles: [{ name: 'Consumption', workloadProfileType: 'Consumption' }]
    zoneRedundant: false
  }
}

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = if (deployBase) {
  name: storageName
  location: location
  sku: { name: 'Standard_LRS' }
  kind: 'StorageV2'
  properties: {
    accessTier: 'Hot'
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: false
    supportsHttpsTrafficOnly: true
  }
}

resource fileService 'Microsoft.Storage/storageAccounts/fileServices@2023-05-01' existing = if (deployBase) {
  parent: storage
  name: 'default'
}

resource share 'Microsoft.Storage/storageAccounts/fileServices/shares@2023-05-01' = if (deployBase) {
  parent: fileService
  name: shareName
  properties: { shareQuota: 1 }
}

resource environmentStorage 'Microsoft.App/managedEnvironments/storages@2024-03-01' = if (deployBase) {
  parent: environmentNew
  name: shareName
  properties: {
    azureFile: {
      accountName: storageName
      accountKey: storage!.listKeys().keys[0].value
      shareName: shareName
      accessMode: 'ReadWrite'
    }
  }
  dependsOn: [share]
}

// == The app (each release)

resource registry 'Microsoft.ContainerRegistry/registries@2023-07-01' existing = {
  name: registryName
}

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: identityName
}

resource environment 'Microsoft.App/managedEnvironments@2024-03-01' existing = {
  name: environmentName
}

resource app 'Microsoft.App/containerApps@2024-03-01' = if (deployApp) {
  name: appName
  location: location
  tags: union(tags, { version: imageTag })
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identity.id}': {} }
  }
  properties: {
    environmentId: environment.id
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        targetPort: 8080
        transport: 'auto'
      }
      registries: [{ server: registry.properties.loginServer, identity: identity.id }]
    }
    template: {
      // Scale to zero, at most one replica: SQLite on the file share has one writer.
      scale: { minReplicas: 0, maxReplicas: 1 }
      volumes: [
        {
          name: 'data'
          storageType: 'AzureFile'
          storageName: shareName
          mountOptions: 'nobrl,uid=1000,gid=1000,file_mode=0600,dir_mode=0700'
        }
      ]
      containers: [
        {
          name: 'dashboard'
          image: '${registry.properties.loginServer}/${appName}:${imageTag}'
          resources: { cpu: json('0.25'), memory: '0.5Gi' }
          volumeMounts: [{ volumeName: 'data', mountPath: '/data' }]
          env: [
            { name: 'PLATFORM_VERSION', value: imageTag }
            { name: 'PLATFORM_DB', value: '/data/dashboard.db' }
            { name: 'PLATFORM_DB_JOURNAL', value: 'delete' }
            { name: 'PLATFORM_DASHBOARD_KEY_FILE', value: '/data/dashboard.key' }
            { name: 'PLATFORM_TENANT_ID', value: tenantId }
            { name: 'PLATFORM_CLIENT_ID', value: clientId }
            { name: 'PLATFORM_REGISTRARS', value: registrars }
          ]
          probes: [{ type: 'Liveness', httpGet: { path: '/healthz', port: 8080 } }]
        }
      ]
    }
  }
  // Only when the same run also deploys the base resources.
  dependsOn: [acrPull, environmentStorage]
}

// Sign-in for people (Container Apps authentication, Entra). The app checks the deploy apps' tokens itself on
// /v1/deployments, so that path and the two public ones are excluded.
resource auth 'Microsoft.App/containerApps/authConfigs@2024-03-01' = if (deployApp) {
  parent: app
  name: 'current'
  properties: {
    platform: { enabled: true }
    globalValidation: {
      unauthenticatedClientAction: 'RedirectToLoginPage'
      redirectToProvider: 'azureactivedirectory'
      excludedPaths: ['/healthz', '/v1/version', '/v1/deployments']
    }
    identityProviders: {
      azureActiveDirectory: {
        enabled: true
        registration: {
          clientId: clientId
          openIdIssuer: '${az.environment().authentication.loginEndpoint}${tenantId}/v2.0'
        }
        validation: { allowedAudiences: ['api://${clientId}', clientId] }
      }
    }
  }
}

output fqdn string = deployApp ? app!.properties.configuration.ingress.fqdn : ''
