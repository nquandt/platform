# 0012: A connection to a sandbox is a grant; programs connect through a relay in a VNet, people through Entra ports

**Status:** Accepted, 2026-12-08, by the owner. Follows [ADR 0011](0011-sand-is-for-sandboxes.md) and requirement
ID-7 of Sand ("No anonymous public port", sand `docs/requirements.md`).

## Context

- Sand runs Docker for an agent in a separate Docker host sandbox (sand `docs/docker-design.md`). The tunnel between
  the two goes through the control plane and an Azure exec stream. It is slow (`docker ps` 840 ms), and each sandbox
  with Docker polls through the control plane, which then never scales to zero.
- Tests on the POC (2026-12-08, sand PR #217 and its test notes) showed what Azure Container Apps sandboxes permit:
  - A sandbox accepts no inbound connection: not from another sandbox, not from a VNet, not over UDP. Its only way
    in is an HTTPS port, and a port accepts only a browser sign-in (Entra or GitHub) or anonymous access.
  - Iroh between two sandboxes stays on a relay (symmetric NAT); the public n0 relay gave about 0.1 MiB/s.
  - A VNet connection on a sandbox group gives outbound access to the VNet only. A sandbox picks it at creation, and
    it cannot change later. Egress rules and ports can change on a running sandbox.
  - With egress Deny, a rule can permit only HTTP (port 80, WebSocket included) to one IP or host, not raw TCP or
    UDP.
  - Through a relay in the VNet: `docker ps` 42 ms, `docker cp` of 100 MB in 1.0 s, 560 to 840 Mbit/s.
- Coming needs, from the owner: a developer tests a dev server or a container web port of an agent; agents in
  Orchestra hand a running build to another agent or a person; maybe later one sandbox for each container. Most
  agents are private and must not open anything.

## Decision

1. **A connection to a sandbox is a grant.** The control plane of Sand owns each grant: a source (a sandbox and a
   port, or a container port of its Docker host), an audience (a person, or a sandbox), an expiry, revocation and an
   audit record. Nothing is reachable without a grant. Identities are sandbox IDs and Entra users, never IP
   addresses. The Docker tunnel is a grant that Sand makes itself, from an agent sandbox to its own Docker host.
2. **Capabilities come from the profile and are off by default.** For example `docker`, `expose` (the sandbox may
   offer a port) and `connect` (the sandbox may use a grant to it). A tool call may ask for a grant; the policy
   allows it at once or asks a person first. A sandbox with no capability opens nothing.
3. **The audience selects the transport.**
   - A person in a browser: an Azure sandbox port with Entra sign-in for that person's object ID only, added for
     the grant and removed after it. No anonymous port (ID-7 stays).
   - A program or another sandbox: a relay in a VNet. Both sides connect out to it; it pairs connections by grant
     ID and checks a credential for each grant. The egress proxy adds the credential, so no sandbox holds it. The
     relay has no public address.
   - Raw TCP from a computer of a developer is a later decision; it must use the same grants.
4. **Each new Azure sandbox gets the VNet connection at creation.** It is inert: the control plane adds the egress
   rule for the relay only while the sandbox has a capability or grant that needs it, and removes it after. The
   VNet holds only the relay, and a network security group limits the sandbox subnet to the relay.
5. **The relay is the cheapest thing that works, and it stops when no grant uses it.** Azure Container Instances
   before a VM. The control plane starts it on the first use (cold start) and stops it after a quiet time.

## Consequences

- Sand: the Docker tunnel moves to the relay in slices, behind a setting, with the exec tunnel as the fallback
  (sand PR #217). The relay protocol carries a grant ID, not a Docker-specific pair. The deploy adds a VNet, the
  subnets, the relay and the VNet connection of the sandbox group. Existing sandboxes keep their path until they are
  made again.
- Orchestra and Agent Plane: a hand-off of a running build is a grant that they ask Sand for; they do not open ports
  or networks themselves.
- Harder: Sand owns a small network (VNet, subnets, a relay with a cold start). A cold start adds time to the first
  Docker command after a quiet time. A grant to a person needs a browser sign-in for each port.
- If Azure later adds a direct network between sandboxes, only the transport under a grant changes.
