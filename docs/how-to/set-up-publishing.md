# Set up publishing for a fork

The release workflow (`.github/workflows/release.yml`) publishes with trusted publishing, so no tokens are stored in
the repository. This was set up once for `jonasyr/typst-preview-plus` and needs nothing more. A fork that publishes
under its own name repeats it. Why the workflow is built this way: [ADR 0006](../adr/0006-release-pipeline.md).

1. In the repository settings on GitHub, create the environment `publish` (Settings, Environments). The publish job
   runs in it, and trusted publishing is tied to its name. Adding yourself as a required reviewer makes every release
   wait for your approval.
2. Visual Studio Marketplace: create a publisher (the `publisher` in `package.json`) in the
   [publisher management page](https://marketplace.visualstudio.com/manage). There, open the publisher, choose
   **Trusted Publishing**, **Create**, and enter the repository owner, the repository, workflow `release.yml` and
   environment `publish`.
3. Open VSX, which accepts trusted publishing only for an extension that already has a version:
   1. Sign in at [open-vsx.org](https://open-vsx.org) with GitHub. Create an
      [Eclipse account](https://accounts.eclipse.org) with email and password, link GitHub to it under Linked
      Accounts, then on the Open VSX profile page **Log in with Eclipse** and agree to the publisher agreement.
   2. Create the namespace with **+** next to Namespaces in the Open VSX settings. If the same name is a Marketplace
      publisher, its extensions stay inactive until you **Claim Ownership** (a public issue at
      `EclipseFdn/open-vsx.org`; option 1, the publisher's extension names a repository you own).
   3. Create an [access token](https://open-vsx.org/user-settings/tokens) restricted to the namespace and to
      publishing, and store it as the secret `OVSX_PAT` of the environment `publish`. While that secret exists, the
      release workflow publishes to Open VSX with it; without it, it uses trusted publishing. This branch stays in
      the workflow on purpose, as the bootstrap for a fork's first release.
   4. After the first release: on the extension's page in the Open VSX settings, add a trusted publisher (GitHub)
      with the repository owner, the repository, workflow `release.yml` and environment `publish`. Then delete the
      secret and the token; later releases use trusted publishing. (Done for this repository after 0.1.0.)
