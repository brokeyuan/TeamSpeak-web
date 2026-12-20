# Production deployment

The GitHub repository is the source of truth for code review and automated
verification. The live Windows service is a separate release directory. A
normal push to main never changes the live directory, the gateway process, or
the Nginx configuration.

## What runs automatically

- Pull requests and pushes to main run .github/workflows/ci.yml.
- The CI workflow runs npm ci, npm run typecheck, and the public test suite.
- The public test suite is reproducible on GitHub-hosted runners. The full
  npm test command remains the local audit suite for private MSI and TS6/CDP
  evidence.
- A v* tag runs .github/workflows/release.yml after the same checks.
- Tag releases publish the Docker image and Android release assets.
- No workflow triggered by a branch push deploys to the Windows production host.

## Preparing a production candidate

Use the Production candidate workflow from the Actions page. Select the
commit, branch, or tag to package and enter a release name such as
voice-20261218.4. The workflow verifies the source, builds it, creates a
manifest with SHA-256 file digests, and uploads the release directory as an
artifact.

The candidate artifact is not live by itself. Download it to the deployment
workstation and inspect its release.json before promotion.

## Promotion checklist

Run the following from a clean checkout or from the downloaded candidate
directory.

1. Confirm the candidate commit passed the CI / Typecheck and test check.
2. Confirm the release manifest and all candidate files match their SHA-256
   digests.
3. Copy the candidate into a new directory under
   D:\Service\ts-voice\releases\<release-name>.
4. Keep the currently serving release directory and its startup script backup.
5. Update the gateway startup script to the candidate release and keep the
   production server mode setting explicit.
6. Update the Nginx static root and WebSocket proxy target if the gateway port
   changes.
7. Run D:\Service\nginx-1.30.4\nginx.exe -t before reloading Nginx.
8. Start or restart the candidate gateway, then verify /api/config, the WSS
   handshake, the entry page, and a two-browser voice call.
9. Record the candidate, previous release, changed files, health checks, and
   rollback target under the deployment evidence directory.

Do not run git pull inside the directory Nginx serves. Production serves an
immutable release directory so a source checkout operation cannot partially
replace live assets.

## Rollback

Keep the previous release directory and its startup script. If a health check
fails, restore the previous startup script and Nginx root, run nginx -t, reload
Nginx, and verify the same health checks against the previous release. The
candidate remains available for diagnosis.

## Required GitHub repository setting

In the repository settings, protect main and require the check
CI / Typecheck and test before merging pull requests. Disable direct pushes
for normal contributors. Keep production approval separate from CI. If a
future workflow gains permission to deploy, bind it to a protected GitHub
Environment named production with required reviewers and use a manual
promotion trigger.
