import fs from 'fs';
import path from 'path';
import {
  vscodeExistingConnectionSectionAnchor,
  vscodeExistingConnectionSectionTitle,
} from '../lib/docsAnchors';
import { load as loadYaml } from 'js-yaml';
import matter from 'gray-matter';
import { Article } from '../types/Article';
import { Link } from '../types/Link';
import {
  buildAptInstallCommand,
  buildRpmInstallCommand,
  buildSetupCommand,
} from '../lib/packageInstall';
import { documentdbDiscordUrl, documentdbLocalPrivacyUrl } from './externalLinks';

const articlesDirectory = path.join(process.cwd(), 'articles');

// Sections served entirely from this file rather than from the cloned
// articles/ tree. Getting Started holds quick starts only; the longer-form
// deployment guides live in their own section, alongside DocumentDB Local.
const virtualSections: Record<string, { landingTitle: string; pages: { slug: string; title: string }[] }> = {
  'linux-packages': {
    landingTitle: 'Linux Packages',
    pages: [
      { slug: '', title: 'Operating a Package Install' },
      { slug: 'offline', title: 'Offline / Air-gapped Install' },
    ],
  },
};

// Keep the credential warning and usage opt-out beside every Docker start command.
const documentdbLocalRunNote = `> [!NOTE]
> Choose a username such as \`admin\`. The image rejects built-in role names such as \`root\`, \`backup\` and \`read\`. By default it reapplies the supplied password on every start, including on an existing volume.
>
> The image sends usage telemetry by default. Add \`-e DOCUMENTDB_USAGE_TELEMETRY=false\` before the image name to turn it off. Gateway metrics over OTLP are a separate opt-in. See [Usage telemetry](/docs/documentdb-local#usage-telemetry) and the [privacy statement](${documentdbLocalPrivacyUrl}).`;

const dockerGuideContent = `# Docker Quick Start

Run DocumentDB locally with Docker and verify the setup before moving to driver code. For installation choices, open [Docker installation](/packages?method=docker) or [Linux packages installation](/packages?method=packages).

## Prerequisites

- [Docker](https://www.docker.com/)
- [mongosh](https://www.mongodb.com/docs/mongodb-shell/install/) for the fastest connection check
- A local port available for DocumentDB (the examples use \`10260\`)

## Start DocumentDB

Pull the image first; this also replaces an older cached \`latest\`:

\`\`\`bash
docker pull ghcr.io/documentdb/documentdb/documentdb-local:latest
\`\`\`

Then start the container:

\`\`\`bash
docker run -dt --name documentdb \\
  -p 127.0.0.1:10260:10260 \\
  -e USERNAME='<YOUR_USERNAME>' \\
  -e PASSWORD='<YOUR_PASSWORD>' \\
  ghcr.io/documentdb/documentdb/documentdb-local:latest \\
  --init-data true
\`\`\`

${documentdbLocalRunNote}

> Replace \`<YOUR_USERNAME>\` and \`<YOUR_PASSWORD>\` with your own credentials. Pass image options after the image name, with each value as a separate argument (for example, \`--init-data true\`).
>
> \`-p 127.0.0.1:10260:10260\` keeps the endpoint on loopback. A bare \`-p 10260:10260\`
> publishes it on **every** interface, which is rarely what you want on a laptop.
>
> \`--init-data true\` seeds the built-in sample data into \`StoreData\`, which the
> verification step below queries. A fresh volume starts without \`StoreData\` by default. The data is
> seeded once per data volume. Existing volumes keep the sample data they were seeded with;
> re-create the volume to seed again. See
> [DocumentDB Local](/docs/documentdb-local) for \`--init-data-path\`, certificate setup,
> and additional runtime options.

Keep \`USERNAME\` to 63 bytes or fewer. The names \`public\` and \`none\` are reserved.
The image also rejects the prefixes \`documentdb\`, \`citus\`, \`pg\` and \`internal_role\` regardless of case.

To keep the password out of \`docker inspect\`, save it in a file named \`documentdb-password\`
that the container can read. Run this command **instead of** the first \`docker run\`.

\`\`\`bash
docker run -dt --name documentdb \\
  -p 127.0.0.1:10260:10260 \\
  -e USERNAME='<YOUR_USERNAME>' \\
  --mount type=bind,source="$PWD/documentdb-password",target=/run/secrets/documentdb,readonly \\
  -e PASSWORD_FILE=/run/secrets/documentdb \\
  ghcr.io/documentdb/documentdb/documentdb-local:latest \\
  --init-data true
\`\`\`

You can replace \`-e PASSWORD_FILE=...\` with \`--password-file /run/secrets/documentdb\` after the image name.
Do not combine a password file with \`PASSWORD\` or \`--password\`. Use one nonempty line of
UTF-8 text without control characters. The image strips one trailing LF or CRLF and rejects
an unreadable or empty file or one containing a NUL byte.

To keep password changes made by a client, start the existing volume with \`--create-user false\`.
This also lets you keep an existing user named after a built-in role. If you load data, supply
that user's current password.

## Verify the container

\`\`\`bash
docker ps --filter "name=documentdb"
\`\`\`

You should see the container in an \`Up\` state with port \`10260\` published.

> [!IMPORTANT]
> \`docker ps\` reports \`Up\` well before DocumentDB accepts connections. Wait for the
> readiness banner, or the first \`mongosh\` call fails with a connection error:
>
> \`\`\`bash
> docker logs -f documentdb
> \`\`\`
>
> Once you see \`=== DocumentDB is ready ===\`, press Ctrl+C to stop following the logs.
> If the container exits first, check the last error before retrying.

## Verify the connection

Use \`mongosh\` to confirm authentication, TLS, and the gateway endpoint are working:

The certificate bypass below is for **local development only**. Use a trusted certificate before connecting over a shared or public network.

\`\`\`bash
mongosh localhost:10260 \\
  -u '<YOUR_USERNAME>' \\
  -p \\
  --authenticationMechanism SCRAM-SHA-256 \\
  --tls \\
  --tlsAllowInvalidCertificates
\`\`\`

Then run a quick health check. On a fresh volume, the sample query needs \`--init-data true\` on the \`docker run\` above.

\`\`\`javascript
db.runCommand({ ping: 1 })

use StoreData

db.stores.find({}, { _id: 0, name: 1, city: 1, "sales.revenue": 1 }).limit(3)
\`\`\`

Write and read back your own document; this does not require sample data:

\`\`\`javascript
use quickstart
db.orders.insertOne({ item: "widget", qty: 5 })
db.orders.find({ item: "widget" })
\`\`\`

If you prefer certificate validation instead of \`--tlsAllowInvalidCertificates\`, follow the certificate steps in [DocumentDB Local](/docs/documentdb-local).

## Persistence and initialization

The quick start command above is ideal for disposable local environments. When you need more control:

- Mount a named volume at \`/data\` to keep data when you replace the container. If you change the mount point, set \`DATA_PATH\` or \`--data-path\` to match. When the image starts PostgreSQL, it rejects paths containing spaces, tabs, newlines, backslashes, \`*\`, \`?\` or \`[\`.
- If the first boot is interrupted during extension setup, the next boot creates any missing extensions.
- Use \`--init-data-path\` for custom \`.js\` scripts. The image skips them on a volume that already holds collections. If a script fails, the container exits. On restart with those scripts it reports \`unhealthy\` and skips the failed run. Fix the scripts and use a fresh volume to retry, or start without the scripts to keep the volume as it is.

The built-in \`StoreData\` sample dataset includes 41,505 documents in \`stores\` and 2 documents in \`ratings\`.

## Stop, start, and remove

\`\`\`bash
docker stop documentdb       # stop, keep the data
docker start documentdb      # bring it back later
docker restart documentdb
docker logs documentdb       # gateway and startup output
\`\`\`

To start over with the disposable container above, remove it and its anonymous volume.

\`\`\`bash
# DESTROYS the container and its anonymous data volume
docker rm -fv documentdb
docker pull ghcr.io/documentdb/documentdb/documentdb-local:latest
# then run the Start DocumentDB command again
\`\`\`

Until you remove it, re-running \`docker run --name documentdb\` fails with
\`Conflict. The container name "/documentdb" is already in use\`. Mount a named volume
(\`-v documentdb-data:/data\`) before storing anything you want to keep.

To upgrade, back up the volume and mount it on the new container. Match the volume's PostgreSQL
major. The \`latest\` image uses PostgreSQL 17. For PostgreSQL 18, use \`pg18-1.3.0\`.
Version 1.3 refuses to start on another major's data. Only an untouched image template is
reinitialized. To change majors, dump the data with the matching image and restore it into
a new volume.

From 1.2, the image updates the DocumentDB extensions on an existing 1.0 or later data volume
when it starts, and logs \`Updating the DocumentDB extensions on this data volume\`. If the
update fails, it is rolled back and the container exits with the volume unchanged. This only
goes forward: an older image starts on the updated volume, but some commands then fail, so back
up the volume first if you may need to go back. To move data from a release before 1.0 or a 1.0
release candidate, start the image on a new volume and reload your data, for example with
\`mongodump\` and \`mongorestore\`.

## Troubleshooting and debugging

If something does not work as expected:

- Confirm port \`10260\` is available and that \`docker ps\` shows the container running
- Inspect startup, authentication, and TLS errors with \`docker logs documentdb\`
- For more gateway detail, re-create the container with \`--log-level debug\` after the image name. \`DOCUMENTDB_LOG_LEVEL\` takes precedence, followed by \`RUST_LOG\` and then \`--log-level\`.
- To export gateway metrics over OTLP, add \`--enable-telemetry true\` after the image name. This sets \`OTEL_METRICS_ENABLED=true\` unless you already set it. Point \`OTEL_EXPORTER_OTLP_ENDPOINT\` at your collector. The default \`http://localhost:4317\` is inside the container. This flag leaves usage telemetry unchanged.
- Use the certificate flow in [DocumentDB Local](/docs/documentdb-local) if your client should validate TLS certificates
- Use [Mongo Shell Quick Start](/docs/getting-started/mongo-shell-quickstart) for a fuller shell walkthrough

## Next steps

- [Mongo Shell Quick Start](/docs/getting-started/mongo-shell-quickstart)
- [Node.js Quick Start](/docs/getting-started/nodejs-setup)
- [Python Quick Start](/docs/getting-started/python-setup)
- [DocumentDB Local](/docs/documentdb-local)
- [Samples Gallery](/samples)
- [Linux Packages Quick Start](/docs/getting-started/packages)
- [Install DocumentDB](/packages?method=packages)
`;

export const linuxPackagesGuideContent = `# Linux Packages Quick Start

Install DocumentDB from the published package repository and get a MongoDB-compatible endpoint on your own host.

The current official release publishes the full stack — extension, gateway, setup wizard and systemd units — for **Ubuntu 24.04 and EL9, on PostgreSQL 17 or 18, amd64 or arm64**. EL9 includes Rocky Linux, AlmaLinux, CentOS Stream, and registered Red Hat Enterprise Linux; [Linux packages installation](/packages?method=packages) supplies the prerequisite command for each family. Starting with v0.116, this is a deliberately smaller prebuilt matrix than earlier releases. The website repository mirrors only official release assets and does not carry older packages forward to make other targets appear current.

**Recommended:** install the complete stack, then create a new private PostgreSQL 18 instance. The commands detect architecture on the Linux host where you run them. For containers or macOS/Windows evaluation, choose [Docker installation](/packages?method=docker).

> [!IMPORTANT]
> Already running DocumentDB from packages? Follow [Upgrading](/docs/linux-packages#upgrading) instead of installing again. Hosts that ran a 1.0 release candidate have no upgrade path; use a clean host. Removing packages preserves database files; reinstalling is not a data reset.

> [!NOTE]
> Need another distribution or PostgreSQL major? On Debian 13 and 14 or Ubuntu 26.04 and 26.10, [PGDG publishes the extension](https://github.com/documentdb/docs/blob/main/getting-started/prebuilt-packages.md#pgdg-extension-packages) as \`postgresql-N-documentdb\` for PostgreSQL 15 to 18. It is extension only, with no gateway or setup wizard. Otherwise, we welcome community builds. Check out the \`v1.3-0\` tag, pass \`--version 1.3.0\`, and use the version-parameterized [packaging scripts](https://github.com/documentdb/documentdb/blob/v1.3-0/packaging/README.md). \`build_packages.sh\` builds the extension, \`gateway/build_gateway_packages.sh\` builds the gateway, and \`build_extra_packages.sh\` builds the common, tools, stand-alone, and meta packages. PostgreSQL 15 is extension-only because the setup tools require PostgreSQL 16 or newer. These builds are on demand and are not official release assets hosted by documentdb.io.

You do not need PostgreSQL already installed — the setup wizard creates and manages its own instance. The install does add the PGDG repository and pull PostgreSQL, PostGIS and around 160 packages (about 140 MB), so pick a host you are willing to have PGDG on.

## Clean-host installer

On a fresh Ubuntu 24.04 or EL9 host, download and run the installer:

\`\`\`sh
curl -fsSLo documentdb-install.sh https://documentdb.io/install.sh &&
sudo sh documentdb-install.sh
\`\`\`

The default is the channel this host already follows, otherwise \`latest\`.
On a clean host this installs v1.3-0 from the \`latest\` channel on PostgreSQL 18.
Add \`--pg-major 17\` for 17. Future \`apt upgrade\` or \`dnf upgrade\` runs follow that channel.
To choose another release, add one option:

- \`--stable\`: the \`stable\` channel, which serves v1.0-0 and takes new releases later than \`latest\`.
- \`--version 1.0.0\`: exactly that release (1.0.0 or later), downloaded from its GitHub
  release and checked against its \`SHA256SUMS\`. No DocumentDB repository is configured,
  so the package manager never upgrades it. The installer also accepts \`X.Y-Z\`,
  \`vX.Y-Z\` and \`X.Y\` (\`1.3\` means \`1.3.0\`). It refuses a pin on a host with a DocumentDB
  repository or a different version of the shared packages or the selected major's packages.

The installer refuses a channel mismatch and never rewrites the repository file.
For example, if the host follows \`latest\`, it refuses \`--stable\`. Rerun with
\`--version latest\` to keep the current channel. Removing the file to switch channels
works only before installation. To move an installed host to \`latest\`,
[edit the repository file yourself](/docs/linux-packages#switch-from-stable-to-latest).

On a configured instance the installer reports status without upgrading packages or
changing credentials. To change versions, follow [Upgrading](/docs/linux-packages#upgrading).

If a purge or \`documentdb-setup --restore\` left data in the default directory, \`install.sh\`
stops. To keep it, install the packages manually and run \`documentdb-setup\` for that
PostgreSQL major. To discard it, see [Remove or reset](/docs/linux-packages#remove-or-reset).

For unattended installation, firewall the gateway port first, then add
\`--yes --accept-external-listen --admin-password-file /secure/path/password\`.
\`--admin-user\` and \`--listen-port\` change the defaults (\`admin\` and \`10260\`).
Use \`--dry-run\` to preview the commands, \`--packages-only\` to skip setup or
\`--no-enable\` to provision without starting or enabling the systemd target.

## Install

These commands use the \`latest\` channel. For \`stable\` (v1.0-0), write \`stable\` in place of \`latest\` in the DocumentDB APT line, or use \`baseurl=https://documentdb.io/rpm/rhel9\` on EL9.

### Ubuntu 24.04, PostgreSQL 18 (APT)

\`\`\`bash
${buildAptInstallCommand('ubuntu24', 'auto', '18')}
\`\`\`

### Rocky Linux, AlmaLinux, or CentOS Stream 9, PostgreSQL 18 (RPM)

\`\`\`bash
${buildRpmInstallCommand('rocky9', 'auto', '18')}
\`\`\`

### Registered Red Hat Enterprise Linux 9, PostgreSQL 18 (RPM)

This command requires an active Red Hat subscription. RHEL exposes CodeReady Builder through
\`subscription-manager\`, not through the \`crb\` repository ID used by Rocky-family systems.

\`\`\`bash
${buildRpmInstallCommand('rhel9', 'auto', '18')}
\`\`\`

For PostgreSQL 17, select it in [Linux packages installation](/packages?method=packages) to generate matching install and setup commands for \`documentdb-17\`; there is no \`documentdb-16\`. Both EL9 flows enable CodeReady Builder, which supplies \`libqhull_r.so.7\` for PostGIS dependencies.

Then install \`mongosh\`, which you need to talk to the endpoint:

\`\`\`bash
# Ubuntu 24.04
curl -fsSL https://pgp.mongodb.com/server-8.0.asc | sudo gpg --dearmor --yes -o /usr/share/keyrings/mongodb.gpg
echo "deb [signed-by=/usr/share/keyrings/mongodb.gpg] https://repo.mongodb.org/apt/ubuntu noble/mongodb-org/8.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb.list
sudo apt update && sudo apt install -y mongodb-mongosh

# EL9
printf '[mongodb-org-8.0]\\nname=MongoDB\\nbaseurl=https://repo.mongodb.org/yum/redhat/9/mongodb-org/8.0/$basearch/\\ngpgcheck=1\\nenabled=1\\ngpgkey=https://pgp.mongodb.com/server-8.0.asc\\n' | sudo tee /etc/yum.repos.d/mongodb.repo
sudo dnf install -y mongodb-mongosh
\`\`\`

## Set up and connect

> [!IMPORTANT]
> The wizard binds the gateway on **all interfaces** (\`0.0.0.0:10260\`) with a self-signed certificate. Firewall port \`10260\` before you run it on anything but a private machine, then read [Before exposing it to a network](/docs/linux-packages#before-exposing-it-to-a-network).

Installing the packages puts files on disk; it does not create a database or start the endpoint. The setup wizard does that:

\`\`\`bash
${buildSetupCommand('18')}
\`\`\`

On a clean host it creates a private PostgreSQL 18 instance, installs the extensions and starts the gateway. It **prompts for the admin password** and enables the stack at boot on systemd hosts.

> If a purge or \`documentdb-setup --restore\` left PostgreSQL data, setup asks before
> reusing it. Without a TTY, setup aborts unless you pass \`--yes\`.
> **\`--yes\` accepts reuse and sets the named admin's password to the one you supply.**
> For a custom data directory, pass the original \`--data-dir\` again.

Sample data is opt-in. Add \`--load-sample-data\` to the setup command to seed the \`StoreData\` database with 41,505 documents in \`stores\` and 2 documents in \`ratings\`. This requires \`mongosh\`; the command above leaves the new instance empty.

For automation, use the complete [unattended setup](/docs/linux-packages#unattended-setup) command. To use PostgreSQL you already manage on this host, follow [Adopt an existing PostgreSQL instance](/docs/linux-packages#adopt-an-existing-postgre-sql-instance); it changes configuration and may require an administrator-controlled restart. For SQL-only use without a gateway, see [Install the PostgreSQL extension only](/docs/linux-packages#install-the-postgre-sql-extension-only).

Now open a shell against the endpoint. The password prompt uses the admin password you chose during setup. The self-signed certificate bypass is for **local development only**; use a trusted certificate for network access.

\`\`\`bash
mongosh localhost:10260 -u admin -p --authenticationMechanism SCRAM-SHA-256 \\
        --tls --tlsAllowInvalidCertificates
\`\`\`

A database and collection are created on first write:

\`\`\`javascript
> use quickstart
> db.orders.insertOne({ item: "widget", qty: 5 })
{ acknowledged: true, insertedId: ObjectId('...') }

> db.orders.find()
[ { _id: ObjectId('...'), item: 'widget', qty: 5 } ]
\`\`\`

**That is a working DocumentDB.** Confirm the service state with \`sudo documentdb-setup --status\` and the version with \`documentdb-gateway --version\`.

## Where to go next

- Build an application: [Node.js Quick Start](/docs/getting-started/nodejs-setup) or [Python Quick Start](/docs/getting-started/python-setup)
- Secure it, manage services, run SQL, upgrade, uninstall, and hosts without systemd: [Operating a package install](/docs/linux-packages)
- Install without internet access: [Offline / air-gapped install](/docs/linux-packages/offline)
- Choose between the published distributions, architectures and PostgreSQL majors: [Linux packages installation](/packages?method=packages)

## Troubleshooting

- \`Unable to locate package documentdb-18\` (apt) / \`No match for argument: documentdb-18\` (dnf) — the DocumentDB repository was not added, or the host is not in the current release matrix. Check [Linux packages installation](/packages?method=packages)
- \`documentdb-18 : Depends: postgresql-18 but it is not installable\` — PGDG was not added first
- \`nothing provides libqhull_r.so.7\` — CRB or CodeReady Builder was not enabled for the selected EL9 family
- \`Authentication failed\` — check the username and password, including whether the password has expired. A bare \`-p\` prompts for the password and needs an interactive shell.
- Anything else — \`sudo documentdb-setup --status\` reports the listener, service states and resolved paths

More failure modes, including hosts without systemd: [Operating a package install](/docs/linux-packages#troubleshooting).

## If you used an earlier repository target

documentdb.io no longer publishes packages for Ubuntu 22.04, Debian 11/12/13, RHEL-compatible 8, or PostgreSQL 16. Existing installations keep running, but receive no package updates and cannot reinstall those packages from documentdb.io.

Empty signed metadata remains at the retired repository URLs so \`apt update\` and \`dnf makecache\` continue to work. Remove the source on a host that will not move to the current matrix:

\`\`\`bash
# Debian / Ubuntu
sudo rm -f /etc/apt/sources.list.d/documentdb.list
sudo apt update

# RHEL-compatible
sudo rm -f /etc/yum.repos.d/documentdb.repo
sudo dnf clean all
\`\`\`

To remain on an older target, use its GitHub release assets or build from the matching source tag. On Debian 13, [PGDG's extension package](https://github.com/documentdb/docs/blob/main/getting-started/prebuilt-packages.md#pgdg-extension-packages) is another option; switching to it is a provider change, not an in-place upgrade. None of these paths is part of the current hosted support matrix.
`;

export const linuxPackagesOperationsContent = `# Operating a package install

Day-2 operations for a DocumentDB installed from Linux packages: securing the endpoint, managing services, running SQL, upgrading, and removal. Install first with the [Linux Packages Quick Start](/docs/getting-started/packages).

## Before exposing it to a network

The gateway binds **all interfaces** (\`0.0.0.0:10260\` and \`[::]:10260\`) by default. The PostgreSQL instance behind it stays on loopback.

Before using this anywhere but a private machine:

- Restrict the listener with \`DOCUMENTDB_LISTEN_ADDR=127.0.0.1:10260\` in \`/etc/documentdb/local/<major>/gateway.env\` and restart the service, or firewall port \`10260\`. Re-running \`documentdb-setup\` keeps a loopback address written this way, and prints \`Keeping gateway bind address\` when it does.
- Use a strong admin password and create per-application users rather than sharing \`admin\`.

### Replace the self-signed certificate

\`tlsAllowInvalidCertificates=true\` disables server authentication. To use a real certificate,
set all three values in \`/etc/documentdb/local/<major>/gateway.env\`:

\`\`\`ini
DOCUMENTDB_TLS_AUTO_GENERATE=false
DOCUMENTDB_TLS_CERT_FILE=/etc/documentdb/tls/server.crt
DOCUMENTDB_TLS_KEY_FILE=/etc/documentdb/tls/server.key
\`\`\`

The gateway runs as \`documentdb-gateway\`. Every parent directory must be traversable by that
account; keep the private key restricted but readable, for example
\`root:documentdb-gateway\` with mode \`0640\`. Restart
\`documentdb-gateway-local@<major>.service\`, verify it is active, and then remove
\`tlsAllowInvalidCertificates=true\` from clients.

## Services and paths

\`\`\`bash
sudo documentdb-setup --status      # gateway listener, service states, resolved paths
documentdb-gateway --version        # DocumentDB version (1.3.0 on latest)
dpkg -l | grep documentdb           # or: rpm -qa | grep documentdb
\`\`\`

| Thing | Where |
| --- | --- |
| Gateway port | \`10260\` |
| PostgreSQL port | \`9700 + <major>\` (9718 for PG 18), loopback only |
| Gateway log | systemd: \`journalctl -u documentdb-gateway-local@18.service\` · otherwise \`/var/lib/documentdb-gateway/gateway.log\` |
| PostgreSQL log | systemd: \`journalctl -u documentdb-postgresql@18.service\` · otherwise \`/var/lib/documentdb-local/<major>/data/pglog.log\` |
| Setup state / gateway env | \`/etc/documentdb/local/<major>/setup.conf\`, \`.../gateway.env\` |

The setup summary shows the log locations for your host. With systemd, use the journal. Without it, check the log files above.

Units are templated per PostgreSQL major:

\`\`\`bash
sudo systemctl status  documentdb-local@18.target
sudo systemctl restart documentdb-local@18.target
sudo systemctl stop    documentdb-local@18.target
\`\`\`

## Adopt an existing PostgreSQL instance

Use this mode only when PostgreSQL already exists **locally on the gateway host** and its service and data remain
operator-owned; remote PostgreSQL adoption is not supported. You need administrator access to change PostgreSQL configuration and restart its service. Back up the instance first. The wizard does not create, delete, start, or stop
that PostgreSQL instance, but it does add managed configuration blocks, create the gateway role,
install the DocumentDB extensions, and register the gateway.

Identify the instance as \`<major>/<name>\`. On Ubuntu, run \`pg_lsclusters\`; a typical instance
is \`18/main\`. The standard PGDG layout on EL9 has one instance per major and also uses
\`18/main\`; add \`--pg-port\` when it listens on a non-default port.

\`\`\`bash
sudo documentdb-setup --target-postgres-instance 18/main --admin-user admin
\`\`\`

If \`shared_preload_libraries\` changed, the first run prints a restart handoff instead of
finishing setup. Restart the operator-managed PostgreSQL service, then re-run the exact setup
command it prints. Typical service names are \`postgresql@18-main.service\` on Ubuntu and
\`postgresql-18.service\` on EL9. The wizard intentionally does not restart an adopted
PostgreSQL instance for you.

The wizard's default \`default_toast_compression\` setting applies to newly written values in
every database on an adopted instance. If other workloads must retain PostgreSQL's own default,
prefix both setup runs with \`sudo DOCUMENTDB_TOAST_COMPRESSION=default\`.

## Install the PostgreSQL extension only

Choose this advanced path for SQL-facing DocumentDB capabilities in PostgreSQL you manage.
It does **not** install the gateway, create a network endpoint for drivers, or run
\`documentdb-setup\`. Shell, driver, and VS Code quick starts require the complete stack instead.

Use the extension package for your PostgreSQL major: \`postgresql-N-documentdb\` on Ubuntu
or \`postgresqlN-documentdb\` on EL9. You own PostgreSQL configuration, extension activation,
and service restarts. Create \`documentdb_extended_rum\` as well as \`documentdb\`:
\`CREATE EXTENSION documentdb CASCADE\` does not pull it in, and without it every index
creation fails. Follow the matching release's [manual package instructions](https://github.com/documentdb/documentdb/blob/v1.3-0/packaging/README.md),
or the [extension-only offline instructions](/docs/linux-packages/offline#smaller-offline-cases)
when PostgreSQL and all extension dependencies are already installed.

## Running SQL against a package-managed private instance

A greenfield PostgreSQL instance runs as the \`documentdb-local\` user on a socket, so a bare
\`psql\` will not find it:

\`\`\`bash
sudo -u documentdb-local psql -h /run/documentdb-local/18/postgresql -p 9718 -d postgres
\`\`\`

\`\`\`sql
SELECT extname, extversion FROM pg_extension WHERE extname LIKE 'documentdb%';
\`\`\`

For an adopted instance, use the operator's existing PostgreSQL connection instead.

## Upgrading

Package installs from v0.116 or v0.117 upgrade in place to 1.0 from the \`stable\` channel; to
take a 1.0.0 install to 1.3, [switch it to \`latest\`](#switch-from-stable-to-latest).
Upgrade the whole stack together. Upgrading only \`postgresql-N-documentdb\` leaves the
gateway, tools, common payload and \`documentdb-N\` at their previous versions.

Back up your data before moving to 1.3. Check your clients, maintenance jobs and PostgreSQL settings.

- Remove retired settings such as \`documentdb.enablePerCollectionPlannerStatistics\` and
  \`documentdb.enableDistinctIndexPushdown\`. PostgreSQL warns about them in \`postgresql.conf\`
  and rejects \`SET\` commands that name them.
- Check \`writeConcern\`. For acknowledged writes to a single node, use \`w: 1\` or \`w: "majority"\`. The gateway returns
  \`BadValue\` for \`w\` from 2 through 50 and \`FailedToParse\` for \`wtimeout\` above 2,147,483,647 ms.
- Check for parallel arrays before building compound indexes. Indexes that track per-path
  metadata reject parallel arrays by default.
- Schedule \`compact\` with \`mode: "full"\` for a maintenance window. It now runs a blocking
  \`VACUUM FULL\` by default.

> [!WARNING]
> A host that ran a 1.0 release candidate (RC1 or RC2) has no upgrade path. Move it to a
> clean host or a new, empty PostgreSQL instance and follow the
> [fresh installation](/docs/getting-started/packages). Removing packages alone does not create a
> fresh database. Package removal preserves PostgreSQL data and in-database content.
> After a purge, setup asks before reusing that data.

On a host with both PostgreSQL 17 and 18, \`documentdb-common\`, \`documentdb-gateway\` and
\`documentdb-postgresql-tools\` serve both majors. Stop both gateways before upgrading and
finish the upgrade for each major. For a manual update or an adopted PostgreSQL instance,
stop the relevant gateway first (\`sudo systemctl stop documentdb-gateway-local@18.service\`
for PostgreSQL 18).

Hosts already on \`latest\` reach 1.3 with a plain upgrade. For unattended APT upgrades
with local configuration changes, use the alternative command below.

\`\`\`bash
# Debian / Ubuntu
sudo apt update &&
sudo apt upgrade

# EL9
sudo dnf upgrade
\`\`\`

**Edited configuration files.** Version 1.3 changes \`/etc/documentdb/gateway/SetupConfiguration.json\`.
If you edited it, \`dpkg\` asks which version to keep. Without a terminal, even \`-y\` can
leave packages unconfigured with \`end of file on stdin at conffile prompt\`.
To keep your copy during an unattended upgrade, run \`sudo apt update\` and use this
instead of \`sudo apt upgrade\`.

\`\`\`bash
sudo DEBIAN_FRONTEND=noninteractive apt-get upgrade -y \\
  -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold
\`\`\`

The new default is saved alongside your file as \`.dpkg-dist\`. If the upgrade already
stopped at the prompt, run \`sudo dpkg --force-confold --configure -a\` to recover.
On EL9, RPM uses \`%config(noreplace)\` and keeps a modified file without prompting.

**Gateway telemetry.** In \`/etc/documentdb/local/<major>/gateway.env\`, set
\`OTEL_METRICS_ENABLED=true\` or \`OTEL_TRACES_ENABLED=true\` to enable exports and
\`OTEL_EXPORTER_OTLP_ENDPOINT\` to select the collector (default \`http://localhost:4317\`).
Explicit \`TelemetryOptions\` keys in \`SetupConfiguration.json\` take precedence.
If \`--force-confold\` kept the 1.2 setting \`TelemetryOptions.Metrics.Enabled=false\`,
\`OTEL_METRICS_ENABLED=true\` has no effect. Remove the matching JSON keys to use the
environment, or set \`TelemetryOptions.Metrics.Enabled\` and \`TelemetryOptions.Tracing.Enabled\`
to \`false\` to keep both exports off. Restart the gateway after changing these settings.

### Finish the upgrade

The \`documentdb-18\` package prints two steps for a configured private PostgreSQL 18
instance. The package scripts can restart an active gateway, but never restart PostgreSQL
or run SQL. These steps assume the gateway uses \`postgres\`.
If your gateway uses another database, take the manual route below.

1. Restart PostgreSQL to load the new libraries. If you used \`--no-enable\`, run
   \`sudo systemctl restart documentdb-postgresql@18.service\` instead of restarting the
   target so the gateway stays down. Without systemd, use the printed \`pg_ctl\` restart command.
2. Run setup with the printed \`--data-dir\` and \`--pg-port\`. Add \`--no-enable\` if you used
   it before. Without \`--admin-user\`, setup runs \`ALTER EXTENSION ... UPDATE\` and keeps
   the admin users and their passwords.

The example uses the default directory and port and adds \`--yes\` to the printed setup
command so it can run without a terminal.

\`\`\`bash
sudo systemctl restart documentdb-local@18.target &&
sudo documentdb-setup --pg-version 18 --data-dir '/var/lib/documentdb-local/18/data' --pg-port 9718 --yes
\`\`\`

Setup adds missing \`shared_preload_libraries\` entries and updates the extensions only in
the \`postgres\` database.

**Manual extension updates.** To update by hand, or for every other database that has
DocumentDB installed, first check that
the extended RUM library is preloaded:

\`\`\`bash
sudo -u documentdb-local psql -h /run/documentdb-local/18/postgresql -p 9718 -d postgres -X -Atc "SHOW shared_preload_libraries;"
\`\`\`

If \`pg_documentdb_extended_rum\` is missing (possible on a 0.116 install), add it before updating;
the update below would succeed without it, and index builds would fail later. If the gateway uses
\`postgres\`, re-run setup as above. If it uses another database, add the library to
\`shared_preload_libraries\` in the instance's \`postgresql.conf\` yourself: setup would point the
gateway back at \`postgres\`. Then restart
PostgreSQL, update the extensions in one transaction, and start the gateway only if that worked:

\`\`\`bash
sudo systemctl restart documentdb-postgresql@18.service &&
sudo -u documentdb-local psql -h /run/documentdb-local/18/postgresql -p 9718 -d postgres \\
  -X -1 -v ON_ERROR_STOP=1 \\
  -c 'ALTER EXTENSION documentdb_core UPDATE;' \\
  -c 'ALTER EXTENSION documentdb UPDATE;' \\
  -c 'CREATE EXTENSION IF NOT EXISTS documentdb_extended_rum CASCADE;' \\
  -c 'ALTER EXTENSION documentdb_extended_rum UPDATE;' &&
sudo systemctl start documentdb-gateway-local@18.service
\`\`\`

\`-1\` runs the statements as one transaction: if any fails, every extension stays at its old version
and the gateway stays stopped. \`-X\` skips \`~/.psqlrc\`, which could otherwise turn \`ON_ERROR_STOP\` off. If DocumentDB is installed in other databases too, run the \`psql\` part for each of them, with
that \`-d\`, before the last line, so the gateway starts only after every database is updated.
PostgreSQL applies intermediate upgrade scripts automatically.

For an adopted PostgreSQL instance, setup never restarts PostgreSQL. After the package upgrade, run
\`sudo documentdb-setup --target-postgres-instance 18/main --yes\` with your cluster name.
If PostgreSQL still has the old libraries loaded or the preload settings changed, setup prints
the restart and setup commands and exits before updating the extensions. Run both commands
in order. For a manual update, use that instance's own \`psql\` connection.

## Switch from \`stable\` to \`latest\`

\`stable\` still serves 1.0.0 and takes new releases later than \`latest\`, which serves 1.3. To move a
1.0.0 install to 1.3 now, point its one repository file at \`latest\` and upgrade the packages.
This is one-way: 1.0 does not run correctly on data that 1.3 has updated, so back up the data
directory first.

\`\`\`bash
# Debian / Ubuntu
sudo sed -i 's/ stable ubuntu24$/ latest ubuntu24/' /etc/apt/sources.list.d/documentdb.list &&
sudo apt update &&
sudo apt upgrade

# EL9: use this instead of the apt commands above
sudo sed -i 's|/rpm/rhel9$|/rpm/latest/rhel9|' /etc/yum.repos.d/documentdb.repo &&
sudo dnf upgrade
\`\`\`

Then [finish the upgrade](#finish-the-upgrade) using the restart and extension update
steps for your instance.

## Remove or reset

On systemd hosts, \`apt remove documentdb-18\` stops the instance. Reinstalling re-enables
\`documentdb-local@18.target\` only if it was enabled before removal. Purging keeps the
\`documentdb-gateway\` system account so retained files keep their owner.

| Action | Setup state | Data under \`/var/lib/documentdb-local/18\` |
| --- | --- | --- |
| \`apt remove documentdb-18\` | kept | kept |
| \`documentdb-setup --restore --pg-version 18\` | removed | kept |
| \`apt purge documentdb-18\` or \`dnf remove documentdb-18\` | removed | kept |
| \`documentdb-local-reset --pg-version 18 --confirm-destroy\` | removed | **deleted** |

To reuse data after a purge or restore, reinstall any missing packages and run
\`sudo documentdb-setup --pg-version 18\` with the original \`--data-dir\` if you used one.
For the default directory and admin, setup asks the following question.

\`\`\`text
Reuse the existing data in /var/lib/documentdb-local/18/data: its databases are kept and the password of 'admin' is set to the one given now. Continue? [y/N]
\`\`\`

Pressing Enter or running without a TTY aborts setup. For unattended reuse, supply
\`--admin-user\` and a password source. \`--yes\` accepts reuse with a warning and sets
that user's password without asking.

### Greenfield: destroy the package-managed instance

\`\`\`bash
# Reset reads setup.conf before removing it, stops the services, and destroys
# the package-managed data directory. Do not run --restore first.
sudo documentdb-local-reset --pg-version 18 --confirm-destroy    # DESTROYS the data directory

# Name the package you installed AND the extension: autoremove does not reap
# postgresql-18-documentdb, and 'remove' would leave config behind.
sudo apt purge --autoremove documentdb-18 postgresql-18-documentdb
sudo dnf remove documentdb-18 postgresql18-documentdb && sudo dnf autoremove
\`\`\`

### Brownfield: detach from an existing PostgreSQL instance

Before restoring, run \`sudo documentdb-setup --status\` and note the gateway port for the major
you are removing.

On a systemd host, a scoped restore stops and disables that major's gateway:

\`\`\`bash
sudo documentdb-setup --restore --pg-version 18
\`\`\`

On a host without systemd, the same scoped restore stops the gateway that setup started for
that major and leaves other majors running. It skips a gateway it has no valid record of; if the
port is still listening afterwards, find the process on it and stop it. Setup runs the gateway
as \`documentdb-gateway\`, so \`sudo -u documentdb-gateway ss -lntp\` shows its PID even in a
container where root's \`ss\` doesn't. An unscoped restore also stops nohup gateways started by
the packaged binary's full path, but it detaches every configured major; re-run setup for the
majors you are keeping:

\`\`\`bash
sudo documentdb-setup --restore --yes
\`\`\`

Restart the adopted PostgreSQL service after restore to apply removal of the managed settings.
On an unscoped multi-major restore, restart each operator-managed PostgreSQL service involved.

Verify that the target gateway port is no longer listening before removing packages. Substitute
the port you noted above; the command should produce no output:

\`\`\`bash
ss -lnt | grep ':10260'
\`\`\`

Then remove the selected major:

\`\`\`bash
sudo apt purge --autoremove documentdb-18 postgresql-18-documentdb
sudo dnf remove documentdb-18 postgresql18-documentdb && sudo dnf autoremove
\`\`\`

Do not run \`documentdb-local-reset\` for brownfield installations: the PostgreSQL instance and
its data belong to the operator. Do not run restore before a greenfield reset either; restore
deletes the state that identifies custom data directories and protects adopted clusters.

On a systemd multi-major host, remove one major at a time and re-check the survivor:
\`documentdb-common\` owns the shared tooling and only \`documentdb-N\` holds it.

## Known package-install issues

Use \`sudo documentdb-setup --status\` to check which gateway is running. Without systemd,
setup checks the listener against the gateway PID it recorded.

| Area | Issue | Affects |
| --- | --- | --- |
| Port conflict | Setup refuses to stop a gateway managed by another service. Choose a free \`--gateway-port\` for this instance. | systemd |
| Stop | A scoped \`documentdb-setup --restore --pg-version N\` skips a nohup gateway it has no valid record of; follow the no-systemd brownfield removal steps above | no systemd |

**Prefer a systemd host for anything you care about**, where the service lifecycle is managed by systemd rather than by the setup script.

## Multiple PostgreSQL majors

Install \`documentdb-N\` for every major you configure. On Ubuntu, \`postgresql-17-documentdb\`
alone does not satisfy \`documentdb-setup\`. Without \`documentdb-17\`, setup reports the following error.

\`\`\`text
[documentdb-setup] ERROR: The documentdb-17 package is not installed. Install it first (sudo apt install documentdb-17): without it, removing another major's package can autoremove documentdb-common, the gateway and these tools while this PostgreSQL 17 install still runs.
\`\`\`

On EL9, install the same package with \`sudo dnf install documentdb-17\`.

Each major also needs its own gateway port — the second one fails on \`Gateway port 10260 is already in use\` unless you pass \`--gateway-port\`:

\`\`\`bash
sudo documentdb-setup --pg-version 17 --use-new-postgres-instance \\
  --gateway-port 10261 --admin-user admin
\`\`\`

## Troubleshooting

Failure modes beyond the four in the [quick start](/docs/getting-started/packages#troubleshooting):

- \`Bad GPG signature\` on \`pgdg-common\` — wrong architecture in the PGDG repository URL
- \`apt install\` hangs in a container — \`export DEBIAN_FRONTEND=noninteractive\` first, and drop the leading \`sudo\` when running as \`root\` (minimal images often have no \`sudo\`). Keep \`sudo -u <user>\`, which switches user; \`su documentdb-local -c\` fails because that account has \`/usr/sbin/nologin\`, so use \`su -s /bin/bash documentdb-local -c '...'\`
- \`ss: command not found\` on a minimal EL9 host — install \`iproute\`; the DocumentDB packages do not pull it in
- \`db.version()\` and \`buildInfo\` in \`mongosh\` report the emulated MongoDB wire version, not DocumentDB's — use \`documentdb-gateway --version\`

## Unattended setup

For a new private instance, supply one password source and pass \`--yes\`. The password must
be one nonempty line of UTF-8 text without control characters. Setup strips one trailing LF or CRLF.

**Check the data directory first.** After a purge or \`--restore\`, \`--yes\` accepts reuse of
the existing data and sets the named admin's password without asking.

\`\`\`bash
printf '%s' "$ADMIN_PW" | sudo documentdb-setup --pg-version 18 \\
  --use-new-postgres-instance --admin-user admin --admin-password-stdin --yes
\`\`\`

For brownfield adoption, replace \`--pg-version 18 --use-new-postgres-instance\` with
\`--target-postgres-instance 18/main\`. You can use
\`--admin-password-file /path/to/protected/file\` instead of stdin.
`;

const linuxPackagesOfflineContent = `# Offline / air-gapped install

An air-gapped host has no route to PGDG either, and DocumentDB pulls PostgreSQL, \`pg_cron\`, \`pgvector\` and PostGIS from there — the release assets alone are not enough. Stage the full dependency closure on a connected machine with the **same distribution, release and architecture** as the target.

For a connected host, use the [Linux Packages Quick Start](/docs/getting-started/packages) instead.

## Stage the bundle (connected machine)

Configure the repositories exactly as for an online install: run the whole [Install](/docs/getting-started/packages#install) block for your distribution **except the final \`sudo apt install -y documentdb-18\` / \`sudo dnf install -y documentdb-18\` line** — delete that line and the \`&& \\\` that precedes it. On RHEL the DocumentDB repository is written by the \`tee /etc/yum.repos.d/documentdb.repo\` line near the end, so stopping earlier leaves \`dnf download\` with nothing to find. Then:

\`\`\`bash
# Debian / Ubuntu
sudo apt-get install -y dpkg-dev
mapfile -t PKGS < <(apt-cache depends --recurse --no-recommends --no-suggests \\
    --no-conflicts --no-breaks --no-replaces --no-enhances documentdb-18 \\
  | grep '^[a-zA-Z0-9]' | sort -u)
mkdir -p bundle && cd bundle
apt-get download "\${PKGS[@]}"
dpkg-scanpackages . /dev/null > Packages && gzip -k Packages
\`\`\`

\`\`\`bash
# RHEL-compatible
sudo dnf install -y dnf-plugins-core createrepo_c
mkdir -p bundle
sudo dnf download --resolve --alldeps --destdir bundle documentdb-18
createrepo_c bundle
\`\`\`

> [!NOTE]
> **Use the full-closure flags, not \`--download-only\`.** \`apt-get install --download-only\` and a bare \`dnf download --resolve\` skip whatever is already installed on the staging machine; the bundle looks complete and the target dies with \`Depends: adduser but it is not installable\`.

Expect ~200 packages / 200 MB (DEB) or ~270 / 170 MB (RPM), mostly PostGIS and GDAL. That is more than an online install downloads, because the closure includes packages already present on the staging machine. The \`unsandboxed as root\` and \`dpkg-scanpackages ... override file\` warnings are harmless.

## Install from the bundle (air-gapped target)

Copy \`bundle/\` across — including the \`Packages\`/\`Packages.gz\` or \`repodata/\` index inside it, which is what makes the next step resolve — and point the package manager at it:

\`\`\`bash
# Debian / Ubuntu
echo "deb [trusted=yes] file:///path/to/bundle ./" \\
  | sudo tee /etc/apt/sources.list.d/documentdb-offline.list
sudo apt-get update
sudo apt install -y documentdb-18
\`\`\`

\`\`\`bash
# RHEL-compatible
printf '%s\\n' '[documentdb-offline]' 'name=DocumentDB offline bundle' \\
  'baseurl=file:///path/to/bundle' 'enabled=1' 'gpgcheck=0' \\
  | sudo tee /etc/yum.repos.d/documentdb-offline.repo
sudo dnf install -y --disablerepo='*' --enablerepo=documentdb-offline documentdb-18
\`\`\`

> [!IMPORTANT]
> The \`--disablerepo\`/\`--enablerepo\` pair is not optional. DNF **aborts the whole transaction** if any enabled repository is unreachable, and every RHEL-compatible image ships \`baseos\`, \`appstream\` and \`extras\` enabled — so without it the install fails with \`Error: Failed to download metadata for repo 'baseos'\` even though your bundle is perfectly good. APT differs here: it only warns about unreachable sources and continues.

\`[trusted=yes]\` / \`gpgcheck=0\` accept the unsigned local directory. Upstream signatures were verified at staging time; \`sha256sum\` the transfer if it crosses an untrusted boundary.

Then continue with [Set up and connect](/docs/getting-started/packages#set-up-and-connect) — \`documentdb-setup\` needs no network.

\`mongosh\` is **not** part of the bundle and the target cannot reach the MongoDB repository, so stage it in the same pass if you want to verify from the air-gapped host — add \`mongodb-mongosh\` to the package list after configuring the MongoDB repository shown in the quick start. Otherwise verify with \`sudo documentdb-setup --status\` and connect from a machine that does have \`mongosh\`.

## Smaller offline cases

If the target already has PostgreSQL, the PGDG extension dependencies (\`postgresql-N-cron\`, \`-pgvector\`, \`-postgis-3\`) and \`jq\`, you do not need a bundle:

- **Extension only, one file** — \`sudo apt install ./ubuntu24.04-postgresql-18-documentdb_1.3-0_amd64.deb\`. No gateway and no \`documentdb-setup\`.
- **Full stack from the release assets** — pass the five packages for the selected PostgreSQL major to a *single* \`apt install\` / \`dnf install\`: \`documentdb-N\`, the matching \`postgresql-N-documentdb\` / \`postgresqlN-documentdb\` extension, \`documentdb-common\`, \`documentdb-gateway\`, and \`documentdb-postgresql-tools\`. For PostgreSQL 18 only, the optional \`documentdb\` meta package may be included; it selects \`documentdb-18\`. Local files resolve dependencies only against enabled repositories, so a package whose dependencies are not included still fails.
`;

const clientInstancePrerequisiteContent = `## Have a running DocumentDB instance?

If yes, keep it and continue with the client prerequisites below. Otherwise, choose one server installation:

- [Docker](/packages?method=docker): run a local container on Linux, macOS, or Windows. Recommended for evaluation and development.
- [Linux packages](/packages?method=packages): install the complete stack, then create a private PostgreSQL instance with the setup wizard.

The [Docker Quick Start](/docs/getting-started/docker) and [Linux Packages Quick Start](/docs/getting-started/packages) include the full server instructions. Do not start a second instance if one is already running.

These examples connect to \`localhost:10260\`, so run the client on the same host as DocumentDB. Use the credentials chosen for Docker, or username \`admin\` and the password chosen during Linux package setup. If you changed the endpoint, use its configured host and port.

Self-signed certificate bypasses below are for **local development only**. For network access, use a trusted certificate. Linux package setup binds the gateway on **all interfaces** by default: firewall port \`10260\` before setup and follow [network and certificate guidance](/docs/linux-packages#before-exposing-it-to-a-network). Docker examples publish only on loopback.
`;

const driverCredentialsContent = `## Set your client credentials

Set these in the terminal that will run your application. Replace the placeholders with your existing instance's credentials (for Linux packages, \`admin\` and your setup password). The driver passes them as raw values, not embedded in a connection URI.

\`\`\`bash
export DOCUMENTDB_USERNAME='<YOUR_USERNAME>'
export DOCUMENTDB_PASSWORD='<YOUR_PASSWORD>'
\`\`\`
`;

const optionalSampleDataContent = `Sample data is **opt-in**, not required for your first insert and read. Linux package installations can add \`--load-sample-data\` during setup, which needs one extra tool; see [Set up and connect](/docs/getting-started/packages#set-up-and-connect). Docker installations can start with \`--init-data true\`. Without these options, \`StoreData\` does not exist. Docker seeds the sample once per data volume: re-creating the container with \`--init-data true\` on a volume that was never seeded loads it without touching your data, and seeding again needs a new volume.`;

const vscodeQuickStartGuideContent = `# Visual Studio Code Quick Start

Use the DocumentDB extension for Visual Studio Code to set up a local DocumentDB instance, browse sample data, and create your first database without leaving the editor.

The extension can create the instance for you: it pulls the official image, creates a container and persistent data volume, generates credentials, waits until the database accepts connections, and saves the connection. It does not install Docker.

Already running DocumentDB? Skip provisioning and [connect your existing instance](#${vscodeExistingConnectionSectionAnchor}).

## Prerequisites

- [Visual Studio Code](https://code.visualstudio.com/)
- The [DocumentDB extension for Visual Studio Code](https://marketplace.visualstudio.com/items?itemName=ms-azuretools.vscode-documentdb)
- Docker Desktop or Docker Engine, set to Linux containers, running wherever VS Code is
- Optional: [mongosh](https://www.mongodb.com/docs/mongodb-shell/install/) for independent connection checks

Docker must be reachable from the environment VS Code runs in. If you work in WSL, a dev container, an SSH remote, or Codespaces, Docker needs to be available there rather than only on your host machine. Setup runs a readiness check and explains what to fix if it cannot reach Docker.

## Install the extension

Install the extension from the VS Code marketplace, or run:

\`\`\`bash
code --install-extension ms-azuretools.vscode-documentdb
\`\`\`

To update an older install, add \`--force\`; without it the command keeps the version you have. Reload VS Code after installing or updating, because the running window keeps using the previous version until then.

## Set up DocumentDB Local

Use guided setup to let the extension provision DocumentDB Local and save its connection. There are no Docker commands for you to run.

1. Open setup using any of these:
   - Select the DocumentDB icon in the activity bar, expand **Your own DocumentDB** in the Connections view, and select **Set up DocumentDB Local**.
   - Run **DocumentDB: Set up DocumentDB Local** from the Command Palette.
   - Open \`vscode://ms-azuretools.vscode-documentdb/local\` from your browser and confirm the prompts. This needs extension version 0.10.1 or later, so install or update the extension first; the link cannot always install it for you.
2. On the **Introduction** step, select **Continue**. Nothing is downloaded or created until the next step.
3. On the **Configure** step, review the defaults and select **Start DocumentDB Local**. The defaults give you an available port (starting at \`10260\`), generated credentials, the \`latest\` official image, and optional sample data. Expand the advanced options to set the port, image tag, or credentials yourself.
4. Wait for setup to finish. The extension creates a container named \`vscode-documentdb-local\` with a persistent volume, then waits until the database accepts connections.
5. Select **Open Connection** to reveal the saved connection, then expand it to browse databases and collections.

Sample data is enabled by default. If you keep it enabled, expand the saved connection to browse the sample database and collections.

Right-click the DocumentDB Local entry to **Start**, **Stop**, **Restart**, or **Delete Container**, and to **Copy Connection String**, **Copy Password**, or **View Logs**. Stopping and starting preserves your data; deleting removes the volume and the generated credentials permanently.

## Alternative: start the container yourself

Use this if you want to manage the container yourself. If DocumentDB is already running, skip this step and [connect your existing instance](#${vscodeExistingConnectionSectionAnchor}).

Start it with Docker:

\`\`\`bash
docker run -dt --pull always --name documentdb \\
  -p 127.0.0.1:10260:10260 \\
  -e USERNAME='<YOUR_USERNAME>' \\
  -e PASSWORD='<YOUR_PASSWORD>' \\
  ghcr.io/documentdb/documentdb/documentdb-local:latest
\`\`\`

${documentdbLocalRunNote}

If you prefer a host installation instead of Docker, use the [Linux Packages Quick Start](/docs/getting-started/packages) on a distribution in the current release matrix.

## ${vscodeExistingConnectionSectionTitle}

Use this for a DocumentDB instance that is already running. You only add a connection; you do not need to run the setup wizard or create another container. Have the instance's port, username, and password ready.

1. Open the **DocumentDB** view in the VS Code activity bar.
2. In the local connection area, select **DocumentDB Local** and start the **New Local Connection** flow.
3. Enter your instance's port (\`10260\` for the command above), username, and password.
4. At the TLS/SSL prompt:
   - For **local development only**, choose **Disable TLS/SSL (Not recommended)** if you are using the default self-signed local setup and have not configured trust for the certificate yet.
   - Keep **Enable TLS/SSL (Default)** if you already configured a trusted local certificate.
5. Finish the wizard and confirm the new connection appears in the connections tree.

## Verify the connection in the extension

Guided setup loads sample data by default unless you turn that option off. The manual Docker command above starts without sample data; the [Docker Quick Start](/docs/getting-started/docker) shows how to enable it.

1. Expand your saved connection. If sample data was loaded, open a sample database and collection to browse the documents.
2. Create your own database and collection from the context menu. An empty instance is expected when sample data is disabled.
3. In your own collection, add a test document like:

\`\`\`json
{
  "name": "VS Code Quick Start",
  "source": "vscode",
  "status": "connected"
}
\`\`\`

Switch between the **Table**, **Tree**, and **JSON** views to confirm the extension can read the document.

If you prefer to validate outside the extension first, use [Mongo Shell Quick Start](/docs/getting-started/mongo-shell-quickstart).

## Import, export, and querying

After the connection works, the extension can help you continue without leaving VS Code:

- Import JSON documents into a collection
- Export query results or full collections
- Browse documents in multiple views with pagination
- Open the query editor and continue with commands from the [API Reference](/docs/reference)

## Troubleshooting and debugging

If setup or the connection does not work on the first try:

- If the browser link does nothing, confirm VS Code is installed and that you allowed the browser to open it. If VS Code opens but setup does not start, install or update the extension, reload VS Code, and open the link again, or run **DocumentDB: Set up DocumentDB Local** from the Command Palette instead
- If VS Code reports that **a DocumentDB deep-link was opened without a connection string**, the extension is older than 0.10.1. Run \`code --install-extension ms-azuretools.vscode-documentdb --force\`, reload VS Code, and open the link again
- If VS Code reports **No extension gallery service configured**, or nothing happens when the extension is missing, the link could not install it for you. This is common on managed devices that use a private marketplace. Install the extension yourself with \`code --install-extension ms-azuretools.vscode-documentdb\`, then open the link again
- If setup reports that Docker is unreachable, fix what it names (Docker not running, or Docker set to Windows containers rather than Linux) and select **Continue setup**; nothing has been created at that point
- Verify the extension is installed and reload VS Code if the DocumentDB view does not appear
- Confirm your local DocumentDB instance is actually running before you connect
- If you used Docker, check \`docker ps\` and \`docker logs documentdb\`
- If you used Linux packages, check \`sudo documentdb-setup --status\`; for a manually built gateway, confirm its process is listening on the port you entered
- If the local connection wizard fails on security, retry and choose the TLS/SSL option that matches your certificate setup
- Use \`mongosh\` to confirm the endpoint works independently of VS Code

For extension-specific help or bugs:

- [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=ms-azuretools.vscode-documentdb)
- [GitHub repository](https://github.com/microsoft/vscode-documentdb)
- [GitHub discussions](https://github.com/microsoft/vscode-documentdb/discussions)
- [GitHub issues](https://github.com/microsoft/vscode-documentdb/issues)
- [DocumentDB Discord](${documentdbDiscordUrl})

## Next steps

- [Documentation for the DocumentDB extension for Visual Studio Code](https://github.com/microsoft/vscode-documentdb/tree/main/docs)
- [Docker Quick Start](/docs/getting-started/docker)
- [Linux Packages Quick Start](/docs/getting-started/packages)
- [Mongo Shell Quick Start](/docs/getting-started/mongo-shell-quickstart)
- [Node.js Quick Start](/docs/getting-started/nodejs-setup)
- [Python Quick Start](/docs/getting-started/python-setup)
- [API Reference](/docs/reference)
`;

const nodejsGuideContent = `# Node.js Quick Start

Connect to DocumentDB from Node.js using the official MongoDB driver.

${clientInstancePrerequisiteContent}

## Prerequisites

- Node.js 20.19 or later (required by the current \`mongodb\` driver)
- npm
- Basic familiarity with JavaScript

${driverCredentialsContent}

## Optional: start a Docker instance

Skip this if you installed Linux packages or already have a running instance. If you chose Docker and have [Docker](https://www.docker.com/) installed, replace the placeholders below with your chosen credentials. This self-contained command also sets the environment variables read by your application:

\`\`\`bash
export DOCUMENTDB_USERNAME='<YOUR_USERNAME>'
export DOCUMENTDB_PASSWORD='<YOUR_PASSWORD>'

docker run -dt --pull always --name documentdb \\
  -p 127.0.0.1:10260:10260 \\
  -e USERNAME="\${DOCUMENTDB_USERNAME:?Set DOCUMENTDB_USERNAME}" \\
  -e PASSWORD="\${DOCUMENTDB_PASSWORD:?Set DOCUMENTDB_PASSWORD}" \\
  ghcr.io/documentdb/documentdb/documentdb-local:latest
\`\`\`

${documentdbLocalRunNote}

Wait for the readiness banner in \`docker logs documentdb\` before connecting; see [Docker Quick Start](/docs/getting-started/docker#verify-the-container).

## Create a project

\`\`\`bash
mkdir my-documentdb-app
cd my-documentdb-app
npm init -y
npm install mongodb
\`\`\`

## Connect and run your first queries

Create an \`index.js\` file. The certificate bypass is for **local development only**, with the default self-signed certificate from Linux package setup or Docker.

\`\`\`javascript
const { MongoClient } = require("mongodb");

const username = process.env.DOCUMENTDB_USERNAME;
const password = process.env.DOCUMENTDB_PASSWORD;

if (!username || !password) {
  throw new Error(
    "Set DOCUMENTDB_USERNAME and DOCUMENTDB_PASSWORD before running this script"
  );
}

const uri = "mongodb://localhost:10260/";
const options = {
  auth: { username, password },
  authSource: "admin",
  tls: true,
  tlsAllowInvalidCertificates: true,
  directConnection: true
};

async function main() {
  const client = new MongoClient(uri, options);

  try {
    await client.connect();

    const db = client.db("quickstart");
    await db.command({ ping: 1 });

    const movies = db.collection("movies");

    await movies.insertMany([
      { title: "The Matrix", year: 1999, genres: ["sci-fi", "action"] },
      { title: "Dune", year: 2021, genres: ["sci-fi", "adventure"] },
      { title: "Arrival", year: 2016, genres: ["sci-fi", "drama"] }
    ]);

    await movies.createIndex({ title: 1 });

    const recentMovies = await movies
      .find(
        { year: { $gte: 2000 } },
        { projection: { _id: 0, title: 1, year: 1 } }
      )
      .sort({ year: -1 })
      .toArray();

    console.log("Connected to DocumentDB");
    console.log(recentMovies);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
\`\`\`

Run the script:

\`\`\`bash
node index.js
\`\`\`

## Connect with a trusted local certificate instead

If you want certificate validation instead of \`tlsAllowInvalidCertificates=true\`, obtain the trusted certificate or CA file for your endpoint and replace the original \`options\` object with the version below. For Linux packages, follow [certificate configuration](/docs/linux-packages#before-exposing-it-to-a-network). For Docker, copy the local certificate with:

\`\`\`bash
docker cp documentdb:/home/documentdb/.local/state/documentdb-gateway/tls/cert.pem ~/documentdb-cert.pem
\`\`\`

\`\`\`javascript
const options = {
  auth: { username, password },
  authSource: "admin",
  tls: true,
  tlsCAFile: "/absolute/path/documentdb-cert.pem",
  directConnection: true
};
\`\`\`

## Next steps

- [Mongo Shell Quick Start](/docs/getting-started/mongo-shell-quickstart)
- [Python Quick Start](/docs/getting-started/python-setup)
- [DocumentDB Local](/docs/documentdb-local)
- [Samples Gallery](/samples)
`;

const pythonQuickStartContent = `# Python Quick Start

Use PyMongo to connect to DocumentDB, verify authentication and TLS, and run your first document queries from Python.

${clientInstancePrerequisiteContent}

## Prerequisites

- Python 3.9 or later
- pip
- Optional: [mongosh](https://www.mongodb.com/docs/mongodb-shell/install/) for independent connection checks

${driverCredentialsContent}

## Optional: start a Docker instance

Skip this if you installed Linux packages or already have a running instance. If you chose Docker and have [Docker](https://www.docker.com/) installed, replace the placeholders below with your chosen credentials. This self-contained command also sets the environment variables read by your application:

\`\`\`bash
export DOCUMENTDB_USERNAME='<YOUR_USERNAME>'
export DOCUMENTDB_PASSWORD='<YOUR_PASSWORD>'

docker run -dt --pull always --name documentdb \\
  -p 127.0.0.1:10260:10260 \\
  -e USERNAME="\${DOCUMENTDB_USERNAME:?Set DOCUMENTDB_USERNAME}" \\
  -e PASSWORD="\${DOCUMENTDB_PASSWORD:?Set DOCUMENTDB_PASSWORD}" \\
  ghcr.io/documentdb/documentdb/documentdb-local:latest
\`\`\`

${documentdbLocalRunNote}

Wait for the readiness banner in \`docker logs documentdb\` before connecting; see [Docker Quick Start](/docs/getting-started/docker#verify-the-container).

## Create a virtual environment (optional)

\`\`\`bash
python3 -m venv .venv
source .venv/bin/activate
\`\`\`

If you do not use a virtual environment, run the next commands with the Python interpreter you plan to use for your app.

## Install PyMongo

\`\`\`bash
python -m pip install pymongo
\`\`\`

> PyMongo already includes the \`bson\` package it needs. Do not install the separate \`bson\` package from PyPI.

## Connect and run your first queries

Create a \`quickstart.py\` file. The certificate bypass is for **local development only**, with the default self-signed certificate from Linux package setup or Docker.

\`\`\`python
import os

from pymongo import MongoClient

username = os.environ.get("DOCUMENTDB_USERNAME")
password = os.environ.get("DOCUMENTDB_PASSWORD")

if not username or not password:
    raise RuntimeError(
        "Set DOCUMENTDB_USERNAME and DOCUMENTDB_PASSWORD before running this script"
    )

client = MongoClient(
    "mongodb://localhost:10260/",
    username=username,
    password=password,
    authSource="admin",
    tls=True,
    tlsAllowInvalidCertificates=True,
)

try:
    client.admin.command("ping")

    db = client["quickstart"]
    movies = db["movies"]

    movies.delete_many({})
    movies.insert_many(
        [
            {"title": "The Matrix", "year": 1999, "genres": ["sci-fi", "action"]},
            {"title": "Dune", "year": 2021, "genres": ["sci-fi", "adventure"]},
            {"title": "Arrival", "year": 2016, "genres": ["sci-fi", "drama"]},
        ]
    )

    movies.create_index("title")

    for movie in movies.find(
        {"year": {"$gte": 2000}},
        {"_id": 0, "title": 1, "year": 1},
    ).sort("year", -1):
        print(movie)
finally:
    client.close()
\`\`\`

Run the script:

\`\`\`bash
python quickstart.py
\`\`\`

You should see the recent movie documents printed after a successful \`ping\`.

## Explore the built-in sample data

${optionalSampleDataContent}

If you loaded the sample, add this snippet after \`client.admin.command("ping")\`:

\`\`\`python
for store in client["StoreData"]["stores"].find(
    {},
    {"_id": 0, "name": 1, "city": 1, "sales.revenue": 1},
).limit(3):
    print(store)
\`\`\`

## Use a trusted local certificate instead

If you want certificate validation instead of \`tlsAllowInvalidCertificates=true\`, obtain the trusted certificate or CA file for your endpoint and replace the original \`MongoClient\` call with the version below. For Linux packages, follow [certificate configuration](/docs/linux-packages#before-exposing-it-to-a-network). For Docker, copy the local certificate with:

\`\`\`bash
docker cp documentdb:/home/documentdb/.local/state/documentdb-gateway/tls/cert.pem ~/documentdb-cert.pem
\`\`\`

\`\`\`python
client = MongoClient(
    "mongodb://localhost:10260/",
    username=username,
    password=password,
    authSource="admin",
    tls=True,
    tlsCAFile="/absolute/path/documentdb-cert.pem",
)
\`\`\`

## Troubleshooting and debugging

If the Python quick start does not work on the first try:

- Verify your local DocumentDB instance is running before you start Python
- If you used Docker, check \`docker ps --filter "name=documentdb"\` and \`docker logs documentdb\`
- If you used Linux packages, check \`sudo documentdb-setup --status\`; for a manually built gateway, confirm its process is listening on port \`10260\`
- If Python cannot import \`pymongo\`, verify the active interpreter with \`python -c "import sys; print(sys.executable)"\` and reinstall with \`python -m pip install pymongo\`
- If you see TLS or certificate errors, either use the default local self-signed flow with \`tlsAllowInvalidCertificates=true\` or switch to a trusted local certificate with \`tlsCAFile\`
- Use [Mongo Shell Quick Start](/docs/getting-started/mongo-shell-quickstart) to validate the endpoint independently of your application code

## Next steps

- [Mongo Shell Quick Start](/docs/getting-started/mongo-shell-quickstart)
- [Node.js Quick Start](/docs/getting-started/nodejs-setup)
- [Visual Studio Code Quick Start](/docs/getting-started/vscode-quickstart)
- [DocumentDB Local](/docs/documentdb-local)
- [API Reference](/docs/reference)
- [Samples Gallery](/samples)
`;

const mongoShellQuickStartContent = `# Mongo Shell Quick Start

Use \`mongosh\` to verify a local DocumentDB instance, inspect sample data, and run your first document commands.

${clientInstancePrerequisiteContent}

## Prerequisites

- [mongosh](https://www.mongodb.com/docs/mongodb-shell/install/)
- Your instance's endpoint and credentials (the examples use \`localhost:10260\`)

## Optional: start a Docker instance

Skip this if you installed Linux packages or already have a running instance. If you chose Docker and have [Docker](https://www.docker.com/) installed:

\`\`\`bash
docker run -dt --pull always --name documentdb \\
  -p 127.0.0.1:10260:10260 \\
  -e USERNAME='<YOUR_USERNAME>' \\
  -e PASSWORD='<YOUR_PASSWORD>' \\
  ghcr.io/documentdb/documentdb/documentdb-local:latest
\`\`\`

${documentdbLocalRunNote}

Replace the placeholders with your own credentials. Wait for the readiness banner in \`docker logs documentdb\` before connecting; see [Docker Quick Start](/docs/getting-started/docker#verify-the-container).

## Connect and verify the connection

Use your existing instance's credentials. The certificate bypass is for **local development only** with a self-signed certificate, whether you used Docker or installed Linux packages.

\`\`\`bash
mongosh localhost:10260 \\
  -u '<YOUR_USERNAME>' \\
  -p \\
  --authenticationMechanism SCRAM-SHA-256 \\
  --tls \\
  --tlsAllowInvalidCertificates
\`\`\`

After you connect, run a quick health check:

\`\`\`javascript
db.runCommand({ ping: 1 })

db.adminCommand({ listDatabases: 1 })
\`\`\`

Successful output confirms authentication, TLS, and the gateway endpoint are working.

## Explore the built-in sample data

${optionalSampleDataContent}

If you did not load the sample, skip directly to **Create your own collection** below.

\`\`\`javascript
use StoreData

db.stores.find(
  {},
  { _id: 0, name: 1, city: 1, "sales.revenue": 1 }
).limit(3)

db.ratings.find({}, { _id: 1, rating: 1 }).limit(2)
\`\`\`

## Create your own collection

\`\`\`javascript
use quickstart

db.movies.deleteMany({})

db.movies.insertMany([
  { title: "The Matrix", year: 1999, genres: ["sci-fi", "action"] },
  { title: "Dune", year: 2021, genres: ["sci-fi", "adventure"] },
  { title: "Arrival", year: 2016, genres: ["sci-fi", "drama"] }
])

db.movies.createIndex({ title: 1 })

db.movies.find(
  { year: { $gte: 2000 } },
  { _id: 0, title: 1, year: 1 }
).sort({ year: -1 })
\`\`\`

## Use a trusted local certificate instead

If you want certificate validation instead of \`--tlsAllowInvalidCertificates\`, obtain the trusted certificate or CA file for your endpoint. For Linux packages, follow [certificate configuration](/docs/linux-packages#before-exposing-it-to-a-network). For Docker, copy the local certificate with:

\`\`\`bash
docker cp documentdb:/home/documentdb/.local/state/documentdb-gateway/tls/cert.pem ~/documentdb-cert.pem
\`\`\`

Then pass your certificate file to \`mongosh\`:

\`\`\`bash
mongosh localhost:10260 \\
  -u '<YOUR_USERNAME>' \\
  -p \\
  --authenticationMechanism SCRAM-SHA-256 \\
  --tls \\
  --tlsCAFile ~/documentdb-cert.pem
\`\`\`

## Troubleshooting and debugging

If \`mongosh\` does not connect on the first try:

- Verify the local DocumentDB instance is running before you connect
- If you used Docker, check \`docker ps --filter "name=documentdb"\` and \`docker logs documentdb\`
- If you used Linux packages, check \`sudo documentdb-setup --status\`; for a manually built gateway, confirm its process is listening on port \`10260\`
- If authentication fails, check the username and password and whether the password has expired. By default, restarting the container reapplies the password supplied to the image.
- If TLS validation fails, either keep \`--tlsAllowInvalidCertificates\` for the default local self-signed setup or switch to \`--tlsCAFile\` with a trusted certificate
- If \`mongosh\` is not installed, follow the [mongosh install guide](https://www.mongodb.com/docs/mongodb-shell/install/)
- Use [Python Quick Start](/docs/getting-started/python-setup) or [Node.js Quick Start](/docs/getting-started/nodejs-setup) to verify the same endpoint from an application driver

## Next steps

- [Visual Studio Code Quick Start](/docs/getting-started/vscode-quickstart)
- [API Reference](/docs/reference)
- [DocumentDB Local](/docs/documentdb-local)
- [Python Quick Start](/docs/getting-started/python-setup)
- [Node.js Quick Start](/docs/getting-started/nodejs-setup)
- [Samples Gallery](/samples)
`;

const gettingStartedIndexArchitectureContent = `## Architecture Components

DocumentDB consists of four primary components:

1. **pg_documentdb_core**: Core PostgreSQL extension that provides native BSON storage, field access, and indexing primitives.
2. **pg_documentdb**: Public API surface that implements document commands, CRUD operations, query execution, and index management.
3. **pg_documentdb_gw**: Gateway that translates MongoDB wire protocol requests into PostgreSQL operations and handles authentication, sessions, and TLS.
4. **pg_documentdb_extended_rum**: The index access method behind DocumentDB's document indexes, required in 1.0.

Together, these components let you use DocumentDB through MongoDB-compatible tools and drivers while still benefiting from PostgreSQL internals.
`;

const gettingStartedIndexStartHereContent = `## Start here

Choose your environment once, create a working instance, then connect with the client that fits your goal:

1. **Choose Docker or Linux packages.** [Docker installation](/packages?method=docker) is recommended for evaluation and development on Linux, macOS, or Windows. [Linux packages installation](/packages?method=packages) is for environments without Docker, or when you need control over PostgreSQL, topology, services, and configuration.
2. **Create a working instance.** Follow the [Docker Quick Start](/docs/getting-started/docker) or [Linux Packages Quick Start](/docs/getting-started/packages). Linux package installation has two stages: install packages, then run the setup wizard. Neither copying a command nor installing files alone proves the endpoint is ready.
3. **Insert and read your first document.** Use the [Visual Studio Code Quick Start](/docs/getting-started/vscode-quickstart), [Node.js Quick Start](/docs/getting-started/nodejs-setup), or [Python Quick Start](/docs/getting-started/python-setup). Keep the same running instance; no second server installation is needed.

For advanced control, [use an existing local PostgreSQL instance](/docs/linux-packages#adopt-an-existing-postgre-sql-instance) with administrator-managed configuration and restart, or [install the PostgreSQL extension only](/docs/linux-packages#install-the-postgre-sql-extension-only). Extension-only installation does not install the gateway, so apps and drivers cannot connect; you use it through SQL.
`;

const gettingStartedIndexVerificationContent = `## Verify your setup

Before moving on to application code, confirm that DocumentDB is reachable and can insert and read a document. For Docker, check \`docker ps --filter "name=documentdb"\` and wait for the readiness banner in \`docker logs documentdb\`; for Linux packages, inspect \`sudo documentdb-setup --status\`.

Run this shell example on the same host as DocumentDB. Use your Docker username, or \`admin\` for Linux packages, and enter your password at the prompt.

The certificate bypass is for **local development only**. Linux package setup binds the gateway on **all interfaces** by default: firewall port \`10260\` before setup and follow [network and certificate guidance](/docs/linux-packages#before-exposing-it-to-a-network).

\`\`\`bash
mongosh localhost:10260 \\
  -u '<YOUR_USERNAME>' \\
  -p \\
  --authenticationMechanism SCRAM-SHA-256 \\
  --tls \\
  --tlsAllowInvalidCertificates
\`\`\`

Then run:

\`\`\`javascript
db.runCommand({ ping: 1 })
use quickstart
db.orders.insertOne({ item: "widget", qty: 5 })
db.orders.find({ item: "widget" })
\`\`\`

The insert should report \`acknowledged: true\`, and the query should return your document. No sample-data loading is required.

For a fuller walkthrough, use the [Mongo Shell Quick Start](/docs/getting-started/mongo-shell-quickstart). Driver-based examples are available in the [Node.js Quick Start](/docs/getting-started/nodejs-setup) and [Python Quick Start](/docs/getting-started/python-setup).
`;

const gettingStartedIndexTroubleshootingContent = `## Troubleshooting and debugging

If setup does not work on the first try:

- For Linux packages, check \`sudo documentdb-setup --status\` and [package troubleshooting](/docs/getting-started/packages#troubleshooting). The default PostgreSQL 18 install uses \`documentdb-local@18.target\`, not the meta-package alias.
- For Docker, confirm the container is running and port \`10260\` is published with \`docker ps\`. Inspect startup, authentication, and TLS errors with \`docker logs documentdb\`.
- If you want certificate validation instead of \`tlsAllowInvalidCertificates=true\`, follow the Linux package [certificate steps](/docs/linux-packages#before-exposing-it-to-a-network) or [DocumentDB Local](/docs/documentdb-local) for Docker.
- For more verbose Docker diagnostics, re-create DocumentDB Local with \`--log-level debug\` after the image name. \`DOCUMENTDB_LOG_LEVEL\` and \`RUST_LOG\` override this flag. See [DocumentDB Local](/docs/documentdb-local).
- To change your installation choice, open [Docker installation](/packages?method=docker) or [Linux packages installation](/packages?method=packages).
`;

const gettingStartedIndexFeatureExplorationContent = `## Explore key features

Once you can connect successfully, continue with these guides:

- [API Reference](/docs/reference) - MongoDB command and operator coverage
- [Postgres Extension API](/docs/postgres-api) - PostgreSQL-side functions, types, and operators
- [DocumentDB Local](/docs/documentdb-local) - Local runtime options, sample data, certificates, and feature notes
- [Architecture under the hood](/docs/architecture) - How the core, extension, and gateway fit together
- [Samples Gallery](/samples) - End-to-end examples you can adapt for your own apps
`;

const gettingStartedIndexNextStepsContent = `## Next Steps

After you finish the initial setup:

- Continue with the [Mongo Shell Quick Start](/docs/getting-started/mongo-shell-quickstart), [Node.js Quick Start](/docs/getting-started/nodejs-setup), or [Python Quick Start](/docs/getting-started/python-setup)
- Explore the [API Reference](/docs/reference) for detailed command and operator documentation
- Join our community to get support and contribute
`;

const articleTitleOverrides: Record<string, string> = {
  'getting-started/index': 'Getting Started',
  'getting-started/aws-setup': 'AWS Setup',
  'getting-started/azure-setup': 'Azure Setup',
  'getting-started/docker': 'Docker Quick Start',
  'getting-started/gcp-setup': 'GCP Setup',
  'getting-started/mongo-shell-quickstart': 'Mongo Shell Quick Start',
  'getting-started/nodejs-setup': 'Node.js Quick Start',
  'getting-started/packages': 'Linux Packages Quick Start',
  'getting-started/python-setup': 'Python Quick Start',
  'getting-started/vscode-extension-guide': 'Visual Studio Code Extension Guide',
  'getting-started/vscode-quickstart': 'Visual Studio Code Quick Start',
  'getting-started/yugabyte-setup': 'YugabyteDB Setup',
};

const articleDescriptionOverrides: Record<string, string> = {
  'getting-started/index':
    'Choose Docker or Linux packages, create a DocumentDB instance, and insert and read your first document with a shell, driver, or editor.',
  'getting-started/packages':
    'Install DocumentDB on Linux with Ubuntu APT or EL9 RPM/dnf packages, set up a private PostgreSQL instance, and run your first query.',
  'getting-started/azure-setup':
    'Deploy and manage DocumentDB on Microsoft Azure for a fully managed experience.',
  'getting-started/vscode-quickstart':
    'Install the VS Code extension, connect to DocumentDB with Docker or Linux packages, and insert and read your first document.',
  'getting-started/nodejs-setup':
    'Connect to DocumentDB with Docker or Linux packages with the MongoDB Node.js driver and run your first queries.',
  'getting-started/python-setup':
    'Connect to DocumentDB with Docker or Linux packages with PyMongo and run your first queries from Python.',
  'getting-started/mongo-shell-quickstart':
    'Connect to DocumentDB with Docker or Linux packages with mongosh and insert and read your first document.',
};

function getArticleKey(section: string, file: string): string {
  return `${section}/${file}`;
}

function replaceFirstHeading(content: string, heading: string): string {
  if (/^#\s+.+$/m.test(content)) {
    return content.replace(/^#\s+.+$/m, `# ${heading}`);
  }

  return `# ${heading}\n\n${content}`;
}

function replaceSection(content: string, pattern: RegExp, replacement: string): string {
  const updatedContent = content.replace(pattern, replacement);
  return updatedContent === content ? `${content.trimEnd()}\n\n${replacement}` : updatedContent;
}

// Keep the versioned examples and defaults in the imported references. These notes
// apply only while the docs repository still describes 1.2.
function annotateVersionedReference(articleKey: string, content: string): string {
  const oldImageAlias = '`latest` and `1.2` point to';
  if (articleKey === 'documentdb-local/index' && content.includes(oldImageAlias)) {
    return content
      .replace(oldImageAlias, '`1.2` points to')
      .replace(/^# DocumentDB Local$/m, '$&\n\n> This reference describes 1.2. See the [Docker Quick Start](/docs/getting-started/docker) for password, volume and telemetry changes in `latest` (1.3).');
  }

  const defaults = '> In 1.3, `documentdb.enablePreImages` and `documentdb.enableCompactVacuumFull` default to `on`. Running `compact` with `mode: "full"` blocks reads and writes during the rewrite.';
  if (articleKey === 'postgres-api/configuration') {
    return content.replace(
      'This page covers the most commonly adjusted settings in DocumentDB 1.2.',
      `$&\n\n${defaults} Gateway settings in \`TelemetryOptions\` take precedence over matching \`OTEL_*\` variables.`,
    );
  }
  if (articleKey === 'postgres-api/functions') {
    return content.replace(/^> \*\*This page describes DocumentDB 1\.2\*\*.*$/m, `$&\n>\n${defaults}`);
  }
  return content;
}

function normalizeArticle(section: string, file: string, frontmatter: Record<string, any>, content: string) {
  const articleKey = getArticleKey(section, file);
  const headingOverride = articleTitleOverrides[articleKey];
  const normalizedFrontmatter = {
    ...frontmatter,
    title: headingOverride ?? frontmatter.title,
    description: articleDescriptionOverrides[articleKey] ?? frontmatter.description,
  };

  let normalizedContent = annotateVersionedReference(articleKey, content);

  if (section === 'getting-started' && file === 'index') {
    normalizedContent = updateGettingStartedIndexContent(normalizedContent);
  }

  if (section === 'getting-started' && file === 'prebuilt-packages') {
    normalizedContent = updatePrebuiltPackagesContent(normalizedContent);
  }

  if (section === 'getting-started' && file === 'azure-setup') {
    normalizedContent = normalizedContent.replace(/Micrtosoft/g, 'Microsoft');
  }

  if (headingOverride) {
    normalizedContent = replaceFirstHeading(normalizedContent, headingOverride);
  }

  return {
    frontmatter: normalizedFrontmatter,
    content: normalizedContent,
  };
}

function splitPrebuiltNavigation(section: string, links: Link[]): Link[] {
  if (section !== 'getting-started') {
    return links;
  }

  const isPrebuiltPackages = (link: Link) =>
    link.link.includes('prebuilt-packages') || /pre-built packages/i.test(link.title);
  const isMergedVscodeGuide = (link: Link) =>
    link.link.includes('vscode-extension-guide') || /visual studio code extension guide/i.test(link.title);
  const gettingStartedQuickLinks: Link[] = [
    {
      title: articleTitleOverrides['getting-started/docker'],
      link: '/docs/getting-started/docker',
    },
    {
      title: articleTitleOverrides['getting-started/packages'],
      link: '/docs/getting-started/packages',
    },
  ];
  const filteredLinks = links.filter((link) => !isPrebuiltPackages(link) && !isMergedVscodeGuide(link));
  const gettingStartedIndex = filteredLinks.find((link) => link.link === 'index.md');

  if (!gettingStartedIndex) {
    return [...gettingStartedQuickLinks, ...filteredLinks];
  }

  const remainingLinks = filteredLinks.filter((link) => link !== gettingStartedIndex);
  return [gettingStartedIndex, ...gettingStartedQuickLinks, ...remainingLinks];
}

function updateGettingStartedIndexContent(content: string): string {
  let updatedContent = content
    .replace(/https:\/\/documentdb\.io(?=\/(?:docs|packages|samples)\b)/g, '')
    .replace(
      /- Full compatibility with MongoDB wire protocol through the `pg_documentdb_api` layer/i,
      '- MongoDB-compatible document operations through the `pg_documentdb` extension and `pg_documentdb_gw` gateway'
    );

  updatedContent = replaceSection(
    updatedContent,
    /## Architecture Components[\s\S]*?(?=\n## Common Use Cases)/i,
    `${gettingStartedIndexArchitectureContent}\n\n`
  );

  updatedContent = replaceSection(
    updatedContent,
    /## Getting Started Options[\s\S]*?(?=\n## Community and Support)/i,
    `${gettingStartedIndexStartHereContent}\n\n${gettingStartedIndexVerificationContent}\n\n${gettingStartedIndexTroubleshootingContent}\n\n${gettingStartedIndexFeatureExplorationContent}\n\n`
  );

  updatedContent = replaceSection(
    updatedContent,
    /## Next Steps[\s\S]*$/i,
    gettingStartedIndexNextStepsContent
  );

  return updatedContent;
}

function updatePrebuiltPackagesContent(content: string): string {
  const legacyClaim =
    'Everything else — PostgreSQL 15/16, Debian 11/12/13, Ubuntu 22.04, RHEL-compatible 8 — is not built by first-party CI for this release. The [package repository](https://documentdb.io/packages) serves those targets the extension package from an earlier release, or build from the tag with the scripts in [`packaging/`](https://github.com/documentdb/documentdb/blob/main/packaging/README.md). PostgreSQL 15 is extension-only: `documentdb-setup` needs 16 or newer.';
  const currentPolicy =
    'Everything else — PostgreSQL 15/16, Debian 11/12/13, Ubuntu 22.04, RHEL-compatible 8 — is not built by first-party CI or hosted by documentdb.io for this release. Starting with v0.116, packages from earlier releases are not carried forward. Build from the matching tag with the [`packaging/` scripts](https://github.com/documentdb/documentdb/blob/v1.3-0/packaging/README.md); PostgreSQL 15 remains extension-only because `documentdb-setup` requires 16 or newer.';

  return content.replace(legacyClaim, currentPolicy);
}

export function getArticleContent(): Article {
  const contentPath = path.join(articlesDirectory, 'content.yml');
  const fileContents = fs.readFileSync(contentPath, 'utf8');
  const article = loadYaml(fileContents) as Article;

  // content.yml is cloned from the docs repo and does not know about sections
  // served from this file, so surface them on the landing page here.
  if (!article.landing.links.some((link) => link.link === '/docs/linux-packages')) {
    const localIndex = article.landing.links.findIndex((link) => link.link === '/docs/documentdb-local');
    const linuxPackagesLink = { title: 'Linux Packages', link: '/docs/linux-packages' };
    article.landing.links.splice(
      localIndex >= 0 ? localIndex + 1 : article.landing.links.length,
      0,
      linuxPackagesLink,
    );
  }

  return article;
}

export function getArticleNavigation(section: string): Link[] {
  const virtual = virtualSections[section];
  if (virtual) {
    return virtual.pages.map(page => ({
      title: page.title,
      link: page.slug ? `/docs/${section}/${page.slug}` : `/docs/${section}`,
    }));
  }

  const navPath = path.join(articlesDirectory, section, 'navigation.yml');

  if (!fs.existsSync(navPath)) {
    return [];
  }

  const fileContents = fs.readFileSync(navPath, 'utf8');
  const rawLinks = loadYaml(fileContents) as Link[];
  const normalizedLinks = splitPrebuiltNavigation(section, rawLinks);
  
  // Transform Markdown file links to published relative URIs
  return normalizedLinks.map(link => {
    // Convert .md file references to proper URIs
    // e.g., "index.md" -> "/docs/section"
    // e.g., "nodejs-setup.md" -> "/docs/section/nodejs-setup"
    let transformedLink = link.link;
    let transformedFile = '';
    
    if (transformedLink.endsWith('.md')) {
      transformedFile = transformedLink.replace('.md', '');
      if (transformedFile === 'index') {
        transformedLink = `/docs/${section}`;
      } else {
        transformedLink = `/docs/${section}/${transformedFile}`;
      }
    } else if (transformedLink.startsWith(`/docs/${section}`)) {
      const remainingPath = transformedLink.slice(`/docs/${section}`.length).replace(/^\/+|\/+$/g, '');
      transformedFile = remainingPath || 'index';
    }
    
    return {
      ...link,
      title: articleTitleOverrides[getArticleKey(section, transformedFile)] ?? link.title,
      link: transformedLink,
      // Recursively transform children if they exist
      children: link.children?.map(child => ({
        ...child,
        title:
          articleTitleOverrides[
            getArticleKey(
              section,
              child.link.endsWith('.md')
                ? child.link.replace('.md', '')
                : child.link.slice(`/docs/${section}`.length).replace(/^\/+|\/+$/g, '') || 'index'
            )
          ] ?? child.title,
        link: child.link.endsWith('.md') 
          ? `/docs/${section}/${child.link.replace('.md', '')}`
          : child.link
      }))
    };
  });
}

export function getMarkdownContent(section: string, file: string = 'index'): string {
  const markdownPath = path.join(articlesDirectory, section, `${file}.md`);

  if (!fs.existsSync(markdownPath)) {
    return '';
  }

  return fs.readFileSync(markdownPath, 'utf8');
}

export function getAllSections(): string[] {
  const sections = fs.readdirSync(articlesDirectory, { withFileTypes: true })
    .filter(dirent => dirent.isDirectory())
    .map(dirent => dirent.name);

  return [...sections, ...Object.keys(virtualSections)];
}

export function getAllArticlePaths(): { section: string; slug: string[] }[] {
  const sections = getAllSections();
  const paths: { section: string; slug: string[] }[] = [];

  sections.forEach(section => {
    const virtual = virtualSections[section];
    if (virtual) {
      virtual.pages.forEach(page => {
        paths.push({ section, slug: page.slug ? [page.slug] : [] });
      });
      return;
    }

    const sectionPath = path.join(articlesDirectory, section);
    const files = fs.readdirSync(sectionPath, { withFileTypes: true })
      .filter(dirent => dirent.isFile() && dirent.name.endsWith('.md'))
      .map(dirent => dirent.name.replace('.md', ''));

    files.forEach(file => {
      if (file === 'index') {
        // For index files, create both /section and /section/index routes
        paths.push({ section, slug: [] });
      } else {
        paths.push({ section, slug: [file] });
      }
    });

    if (section === 'getting-started') {
      paths.push({ section, slug: ['docker'] });
      paths.push({ section, slug: ['packages'] });
    }
  });

  const uniquePaths = new Map<string, { section: string; slug: string[] }>();
  paths.forEach((entry) => {
    const key = `${entry.section}/${entry.slug.join('/')}`;
    uniquePaths.set(key, entry);
  });

  return Array.from(uniquePaths.values());
}

export function getArticleByPath(section: string, slug: string[] = []): {
  content: string;
  frontmatter: {
    title?: string;
    [key: string]: any;
  };
  navigation: Link[];
  section: string;
  file: string;
} | null {
  const file = slug.length > 0 ? slug[slug.length - 1] : 'index';
  const navigation = getArticleNavigation(section);

  if (section === 'linux-packages' && file === 'index') {
    return {
      content: linuxPackagesOperationsContent,
      frontmatter: {
        title: 'Operating a Package Install',
        description: 'Secure, manage, upgrade and remove a DocumentDB installed from Linux packages, including known package-install issues.',
      },
      navigation,
      section,
      file,
    };
  }

  if (section === 'linux-packages' && file === 'offline') {
    return {
      content: linuxPackagesOfflineContent,
      frontmatter: {
        title: 'Offline / Air-gapped Install',
        description: 'Stage a full dependency closure on a connected machine and install DocumentDB on a host with no internet access.',
      },
      navigation,
      section,
      file,
    };
  }

  if (section === 'getting-started' && file === 'docker') {
    return {
      content: dockerGuideContent,
      frontmatter: {
        title: articleTitleOverrides[getArticleKey(section, file)],
        description: 'Start DocumentDB Local with Docker, verify the connection, and find troubleshooting and next-step guidance.',
      },
      navigation,
      section,
      file,
    };
  }

  if (section === 'getting-started' && file === 'packages') {
    return {
      content: linuxPackagesGuideContent,
      frontmatter: {
        title: articleTitleOverrides[getArticleKey(section, file)],
        description: articleDescriptionOverrides[getArticleKey(section, file)],
      },
      navigation,
      section,
      file,
    };
  }

  if (section === 'getting-started' && file === 'nodejs-setup') {
    return {
      content: nodejsGuideContent,
      frontmatter: {
        title: articleTitleOverrides[getArticleKey(section, file)],
        description: articleDescriptionOverrides[getArticleKey(section, file)],
      },
      navigation,
      section,
      file,
    };
  }

  if (section === 'getting-started' && file === 'python-setup') {
    return {
      content: pythonQuickStartContent,
      frontmatter: {
        title: articleTitleOverrides[getArticleKey(section, file)],
        description: articleDescriptionOverrides[getArticleKey(section, file)],
      },
      navigation,
      section,
      file,
    };
  }

  if (section === 'getting-started' && file === 'vscode-quickstart') {
    return {
      content: vscodeQuickStartGuideContent,
      frontmatter: {
        title: articleTitleOverrides[getArticleKey(section, file)],
        description: articleDescriptionOverrides[getArticleKey(section, file)],
      },
      navigation,
      section,
      file,
    };
  }

  if (section === 'getting-started' && file === 'mongo-shell-quickstart') {
    return {
      content: mongoShellQuickStartContent,
      frontmatter: {
        title: articleTitleOverrides[getArticleKey(section, file)],
        description: articleDescriptionOverrides[getArticleKey(section, file)],
      },
      navigation,
      section,
      file,
    };
  }

  const rawContent = getMarkdownContent(section, file);
  
  if (!rawContent) {
    return null;
  }

  // Parse front matter
  const { data: frontmatter, content } = matter(rawContent);
  const normalizedArticle = normalizeArticle(section, file, frontmatter, content);

  return {
    content: normalizedArticle.content,
    frontmatter: normalizedArticle.frontmatter,
    navigation,
    section,
    file
  };
}
