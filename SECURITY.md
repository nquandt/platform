# Security policy

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: on the repository's **Security** tab, choose **Report a vulnerability**
(a private security advisory). Include the version or commit, the steps to reproduce, and the impact you expect.

You should get an answer within a week. A confirmed problem is fixed in a new release, and the advisory is
published when the fix is out.

## Scope

This repository holds cross-product documents and the platform dashboard (`dashboard/`). In scope: the dashboard
and the workflows. A problem in one of the products (Sand, Switchboard, Agent Plane, Orchestra, Footing) goes to
that product's repository. Out of scope: a deployment that someone else runs, and problems in third-party
dependencies that are already known upstream (report those upstream).

Only the latest dashboard release gets security fixes.
