import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { kebabCase } from 'change-case';
import {
  getArticleByPath,
  linuxPackagesGuideContent,
  linuxPackagesOperationsContent,
} from '../app/services/articleService';
import {
  buildAptInstallCommand,
  buildRpmInstallCommand,
  buildSetupCommand,
} from '../app/lib/packageInstall';
import { FALLBACK_RELEASES } from '../app/lib/releaseInfo';

function getCodeBlocks(content: string, language: string): string[] {
  const pattern = new RegExp('```' + language + '\\n([\\s\\S]*?)\\n```', 'g');
  return Array.from(content.matchAll(pattern), (match) => match[1]);
}

const readRepoFile = (file: string) => fs.readFileSync(fileURLToPath(new URL(`../${file}`, import.meta.url)), 'utf8');

describe('Linux package articles', () => {
  beforeEach(() => {
    const fixturePaths = new Map(
      ['index.md', 'navigation.yml'].map((file) => [
        path.join(process.cwd(), 'articles', 'getting-started', file),
        fileURLToPath(new URL(`./fixtures/getting-started/${file}`, import.meta.url)),
      ]),
    );
    const existsSync = fs.existsSync;
    const readFileSync = fs.readFileSync;

    vi.spyOn(fs, 'existsSync').mockImplementation((file) =>
      existsSync(fixturePaths.get(file.toString()) ?? file),
    );
    vi.spyOn(fs, 'readFileSync').mockImplementation((file, options) =>
      readFileSync(fixturePaths.get(file.toString()) ?? file, options),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses the shared Linux package install and fresh-instance setup commands', () => {
    const blocks = getCodeBlocks(linuxPackagesGuideContent, 'bash');

    expect(blocks).toContain(buildAptInstallCommand('ubuntu24', 'auto', '18'));
    expect(blocks).toContain(buildRpmInstallCommand('rocky9', 'auto', '18'));
    expect(blocks).toContain(buildRpmInstallCommand('rhel9', 'auto', '18'));
    expect(blocks).toContain(buildSetupCommand('18'));
    expect(linuxPackagesGuideContent).toContain('amd64 or arm64');
    // Existing installs must see the upgrade route before the first install command.
    expect(linuxPackagesGuideContent.indexOf('(/docs/linux-packages#upgrading)')).toBeGreaterThan(-1);
    expect(linuxPackagesGuideContent.indexOf('(/docs/linux-packages#upgrading)')).toBeLessThan(
      linuxPackagesGuideContent.indexOf('```bash'),
    );
    expect(linuxPackagesGuideContent).toContain(
      'Removing packages preserves database files',
    );
    expect(linuxPackagesGuideContent).toContain('**all interfaces**');
    expect(linuxPackagesGuideContent).toContain('Firewall port `10260`');
    expect(linuxPackagesGuideContent).toContain('**local development only**');
    expect(linuxPackagesGuideContent).toContain('> use quickstart');
    expect(linuxPackagesGuideContent).toContain('db.orders.insertOne(');
    expect(linuxPackagesGuideContent).toContain('db.orders.find(');
    expect(linuxPackagesGuideContent).toContain(
      'mongosh localhost:10260 -u admin -p --authenticationMechanism',
    );
    expect(getArticleByPath('getting-started', ['packages'])?.frontmatter.description)
      .toContain('Ubuntu APT or EL9 RPM/dnf packages');
  });

  it('aligns the Getting Started article and renderer with goal-based installation choices', async () => {
    const article = getArticleByPath('getting-started', []);
    if (!article) {
      throw new Error('Missing Getting Started landing article');
    }

    const startHere = article.content.split('## Start here')[1]?.split('## Verify your setup')[0];
    expect(startHere).toContain('/packages?method=packages');
    expect(startHere).toContain('/packages?method=docker');
    expect(startHere?.indexOf('/packages?method=docker')).toBeLessThan(
      startHere?.indexOf('/packages?method=packages') ?? -1,
    );
    expect(startHere).toContain('recommended for evaluation and development');
    expect(startHere).toContain('install packages, then run the setup wizard');
    expect(startHere).toContain('no second server installation is needed');
    expect(article.content).toContain('db.orders.insertOne(');
    expect(article.content).toContain('db.orders.find(');
    expect(article.content).toContain('acknowledged: true');
    expect(article.content).toContain('Run this shell example on the same host as DocumentDB');
    expect(article.content).toContain('## Architecture Components');
    expect(article.content).toContain('four primary components');
    expect(article.content).toContain('**pg_documentdb_extended_rum**');
    expect(article.content).toContain('## Common Use Cases');
    expect(article.content).toContain('## Community and Support');
    const packageIndex = article.navigation.findIndex((item) =>
      item.link === '/docs/getting-started/packages',
    );
    const dockerIndex = article.navigation.findIndex((item) =>
      item.link === '/docs/getting-started/docker',
    );
    expect(dockerIndex).toBeGreaterThanOrEqual(0);
    expect(packageIndex).toBeGreaterThan(dockerIndex);

    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    const source = await readFile(
      fileURLToPath(new URL('../app/docs/[section]/[[...slug]]/page.tsx', import.meta.url)),
      'utf8',
    );

    expect(source).toContain('href="/packages?method=packages"');
    // The Docker card has one destination; the install page would only repeat its command.
    expect(source).not.toContain('href="/packages?method=docker"');
    expect(source.indexOf('href="/docs/getting-started/docker"')).toBeLessThan(
      source.indexOf('href="/packages?method=packages"'),
    );
    expect(source).toContain('-p 127.0.0.1:10260:10260');
    expect(source).not.toContain('-p 10260:10260');
    expect(source).toContain("-e USERNAME='<YOUR_USERNAME>'");
    expect(source).toContain("-e PASSWORD='<YOUR_PASSWORD>'");
    expect(source).not.toContain('Pre-GA');
  });

  it('offers both server methods before client-specific setup or optional Docker commands', () => {
    for (const slug of ['nodejs-setup', 'python-setup', 'mongo-shell-quickstart']) {
      const article = getArticleByPath('getting-started', [slug]);
      if (!article) {
        throw new Error(`Missing client quick start ${slug}`);
      }
      const content = article.content;
      const prerequisite = content.split('## Have a running DocumentDB instance?')[1]
        ?.split('## Prerequisites')[0];

      expect(prerequisite, slug).toContain('/packages?method=packages');
      expect(prerequisite, slug).toContain('/packages?method=docker');
      expect(prerequisite, slug).toContain('localhost:10260');
      expect(prerequisite, slug).toContain('username `admin`');
      expect(prerequisite, slug).toContain('**local development only**');
      expect(prerequisite, slug).toContain('firewall port `10260`');
      expect(content, slug).toContain('## Optional: start a Docker instance');
      expect(content, slug).toContain('Skip this if you installed Linux packages');
      expect(content, slug).toContain('Wait for the readiness banner');
      expect(content, slug).not.toContain('For the fastest local setup');
      expect(content.indexOf('/packages?method=packages'), slug).toBeLessThan(
        content.indexOf('docker run'),
      );
    }
  });

  it('keeps first writes independent of optional sample data for both installation methods', () => {
    for (const slug of ['python-setup', 'mongo-shell-quickstart']) {
      const content = getArticleByPath('getting-started', [slug])?.content;
      expect(content, slug).toContain('not required for your first insert and read');
      expect(content, slug).toContain('`--load-sample-data` during setup');
      expect(content, slug).toContain('see [Set up and connect](/docs/getting-started/packages#set-up-and-connect)');
      expect(content, slug).toContain('`--init-data true`');
    }
    const docker = getArticleByPath('getting-started', ['docker'])?.content;
    expect(docker).toContain('db.orders.insertOne(');
    expect(docker).toContain('db.orders.find(');
  });

  it('documents trusted certificates without requiring Docker for Linux package clients', () => {
    for (const slug of ['nodejs-setup', 'python-setup', 'mongo-shell-quickstart']) {
      const content = getArticleByPath('getting-started', [slug])?.content;
      expect(content, slug).toContain('For Linux packages, follow [certificate configuration]');
      expect(content, slug).toContain('/docs/linux-packages#before-exposing-it-to-a-network');
      expect(content, slug).toContain('For Docker, copy the local certificate with:');
      expect(content, slug).toContain('tlsCAFile');
    }
  });

  it('links to rendered section anchors in the advanced Linux packages guide', () => {
    const anchors = Array.from(
      linuxPackagesOperationsContent.matchAll(/^## (.+)$/gm),
      (match) => kebabCase(match[1]),
    );
    for (const slug of [
      [], ['packages'], ['nodejs-setup'], ['python-setup'], ['mongo-shell-quickstart'],
    ]) {
      const article = getArticleByPath('getting-started', slug);
      if (!article) {
        throw new Error(`Missing Getting Started article ${slug.join('/')}`);
      }
      const links = Array.from(
        article.content.matchAll(/\]\(\/docs\/linux-packages#([^)]+)\)/g),
        (match) => match[1],
      );
      expect(links.length).toBeGreaterThan(0);
      for (const anchor of links) {
        expect(anchors).toContain(anchor);
      }
    }
  });

  it('keeps advanced setup details out of the quick start', () => {
    expect(linuxPackagesGuideContent).toContain(
      '/docs/linux-packages#unattended-setup',
    );
    expect(linuxPackagesGuideContent).toContain(
      '/docs/linux-packages#adopt-an-existing-postgre-sql-instance',
    );
    expect(linuxPackagesGuideContent).not.toContain('--admin-password-stdin');
    expect(linuxPackagesGuideContent).not.toContain('--target-postgres-instance');
  });

  it('documents the supported brownfield adoption workflow', () => {
    expect(linuxPackagesOperationsContent).toContain(
      '## Adopt an existing PostgreSQL instance',
    );
    expect(linuxPackagesOperationsContent).toContain(
      'sudo documentdb-setup --target-postgres-instance 18/main --admin-user admin',
    );
    expect(linuxPackagesOperationsContent).toContain(
      'The wizard intentionally does not restart an adopted',
    );
    expect(linuxPackagesOperationsContent).toContain(
      'DOCUMENTDB_TOAST_COMPRESSION=default',
    );
    expect(linuxPackagesOperationsContent).toContain(
      '**locally on the gateway host**',
    );
    expect(linuxPackagesOperationsContent).toContain(
      'remote PostgreSQL adoption is not supported',
    );
    expect(linuxPackagesOperationsContent).toContain(
      'administrator access to change PostgreSQL configuration and restart its service',
    );
  });

  it('keeps extension-only guidance advanced and systemd names per major', () => {
    expect(linuxPackagesGuideContent).toContain(
      '/docs/linux-packages#install-the-postgre-sql-extension-only',
    );
    expect(linuxPackagesOperationsContent).toContain(
      '## Install the PostgreSQL extension only',
    );
    expect(linuxPackagesOperationsContent).toContain(
      'does **not** install the gateway, create a network endpoint for drivers',
    );
    expect(linuxPackagesOperationsContent).toContain(
      'sudo systemctl restart documentdb-local@18.target',
    );
    expect(linuxPackagesOperationsContent).not.toContain(
      'sudo systemctl restart documentdb-local.target',
    );
  });

  it('distinguishes scoped systemd restore from no-systemd cleanup', () => {
    expect(linuxPackagesOperationsContent).toContain(
      'sudo documentdb-setup --restore --pg-version 18',
    );
    expect(linuxPackagesOperationsContent).toContain(
      'sudo documentdb-setup --restore --yes',
    );
    // Both copies must state the same no-systemd behaviour, including the exception.
    const packageInstall = fs.readFileSync(
      fileURLToPath(new URL('../PACKAGE-INSTALL.md', import.meta.url)),
      'utf8',
    );
    const noSystemd = (text: string) =>
      text.match(/On a host without systemd, the same scoped restore[\s\S]*?majors you are keeping:/)?.[0]
        .replace(/\s+/g, ' ');
    expect(noSystemd(linuxPackagesOperationsContent)).toMatch(
      /the same scoped restore stops the gateway that setup started for that major and leaves other majors running/,
    );
    expect(noSystemd(linuxPackagesOperationsContent)).toMatch(/skips a gateway it has no valid record of/);
    expect(noSystemd(packageInstall)).toBe(noSystemd(linuxPackagesOperationsContent));
    expect(linuxPackagesOperationsContent).toContain(
      'Restart the adopted PostgreSQL service after restore',
    );
    expect(linuxPackagesOperationsContent).toContain(
      "the command should produce no output",
    );
  });

  it('provides a complete unattended setup command', () => {
    expect(linuxPackagesOperationsContent).toContain(
      `printf '%s' "$ADMIN_PW" | sudo documentdb-setup --pg-version 18`,
    );
    expect(linuxPackagesOperationsContent).toContain(
      '--use-new-postgres-instance --admin-user admin --admin-password-stdin --yes',
    );
  });

  it('keeps package download and source links on the mirrored release', () => {
    const tags = [
      ...`${linuxPackagesGuideContent}\n${linuxPackagesOperationsContent}`.matchAll(/documentdb\/(?:releases\/download|blob)\/(v[^/]+)\//g),
    ].map((match) => match[1]);

    expect(tags.length).toBeGreaterThan(0);
    expect(new Set(tags)).toEqual(new Set([FALLBACK_RELEASES.latest.tagName]));
  });

  it('uses the current release package guide and artifact version', () => {
    const offlineGuide = getArticleByPath('linux-packages', ['offline']);

    expect(linuxPackagesGuideContent).toContain(
      'documentdb/blob/v1.3-0/packaging/README.md',
    );
    expect(linuxPackagesGuideContent).toContain(
      '`--load-sample-data` to the setup command to seed the `StoreData` database',
    );
    expect(offlineGuide?.content).toContain(
      'ubuntu24.04-postgresql-18-documentdb_1.3-0_amd64.deb',
    );
    expect(offlineGuide?.content).toContain(
      'pass the five packages for the selected PostgreSQL major',
    );
    expect(offlineGuide?.content).toContain(
      'For PostgreSQL 18 only, the optional `documentdb` meta package may be included',
    );
    expect(offlineGuide?.content).toContain('`documentdb-common`');
    expect(offlineGuide?.content).toContain('`documentdb-gateway`');
    expect(offlineGuide?.content).toContain('`documentdb-postgresql-tools`');
    expect(offlineGuide?.content).not.toContain('pass all six files');
    expect(linuxPackagesOperationsContent).not.toContain(
      '## Known issues in 0.116',
    );
  });

  it('keeps package setup rerunnable and reinstall wording data-safe', async () => {
    const packageBlocks = getCodeBlocks(linuxPackagesGuideContent, 'bash');
    const mongoRepositoryBlock = packageBlocks.find((block) =>
      block.includes('https://pgp.mongodb.com/server-8.0.asc'),
    );

    expect(mongoRepositoryBlock).toContain(
      'gpg --dearmor --yes -o /usr/share/keyrings/mongodb.gpg',
    );
    expect(linuxPackagesOperationsContent).toContain(
      'Removing packages alone does not',
    );
    expect(linuxPackagesOperationsContent).toMatch(
      /package removal preserves PostgreSQL data and in-database content/i,
    );
    expect(linuxPackagesOperationsContent).not.toContain(
      'remove the earlier packages and perform the current',
    );

    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    const packageInstall = await readFile(
      fileURLToPath(new URL('../PACKAGE-INSTALL.md', import.meta.url)),
      'utf8',
    );

    expect(packageInstall).toContain(
      'five packages for the selected PostgreSQL major',
    );
    expect(packageInstall).toContain(
      'the optional `documentdb` meta package may be included',
    );
    expect(packageInstall).toContain(
      'Removing packages',
    );
    expect(packageInstall).toContain(
      'alone does not create a fresh database',
    );
    expect(packageInstall).not.toContain('Pass the whole set');
  });

  it('does not list the fixed setup core-version update as a current issue', () => {
    expect(linuxPackagesOperationsContent).not.toContain(
      'does not run `ALTER EXTENSION documentdb_core UPDATE`',
    );
    expect(linuxPackagesOperationsContent).toContain(
      'ALTER EXTENSION documentdb_core UPDATE;',
    );
  });

  it('documents the current opt-in StoreData sample', async () => {
    const dockerGuide = getArticleByPath('getting-started', ['docker']);
    expect(dockerGuide?.content).toContain('use StoreData');
    expect(dockerGuide?.content).toContain(
      '41,505 documents in `stores` and 2 documents in `ratings`',
    );
    expect(dockerGuide?.content).toContain(
      'Existing volumes keep the sample data they were seeded with',
    );
    // The 1.2 image updates the extensions on a 1.0 or later volume at start, one way.
    expect(dockerGuide?.content).toContain(
      'the image updates the DocumentDB extensions on an existing 1.0 or later data volume',
    );
    expect(dockerGuide?.content).toContain('This only\ngoes forward');
    expect(dockerGuide?.content).not.toContain('does not update the DocumentDB schema');
    expect(dockerGuide?.content).not.toContain('use sampledb');

    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    const source = await readFile(
      fileURLToPath(new URL('../app/services/articleService.ts', import.meta.url)),
      'utf8',
    );

    // The DocumentDB Local page comes from the docs repo; the site adds no image or sample section.
    expect(source).not.toContain('Currently identical to');
    expect(source).not.toContain(
      '5 users, 5 products, 4 orders, and 2',
    );
  });

  it('explains how 1.3 handles credentials, existing volumes and custom initialization', () => {
    const docker = getArticleByPath('getting-started', ['docker'])!.content.replace(/\s+/g, ' ');
    expect(docker).toContain('built-in role names such as `root`, `backup` and `read`');
    expect(docker).toContain('reapplies the supplied password on every start');
    expect(docker).toContain('--create-user false');
    expect(docker).toContain('--password-file /run/secrets/documentdb');
    expect(docker).toContain('refuses to start on another major\'s data');
    expect(docker).toContain(`pg18-${FALLBACK_RELEASES.latest.metaVersion}`);
    expect(docker).toContain('spaces, tabs, newlines, backslashes, `*`, `?` or `[`');
    expect(docker).toContain('skips them on a volume that already holds collections');
    expect(docker).toContain('reports `unhealthy`');
  });

  it('mounts the password file without also supplying a password to Docker', () => {
    const docker = getArticleByPath('getting-started', ['docker'])!.content;
    const command = getCodeBlocks(docker, 'bash').find((block) => block.includes('PASSWORD_FILE='));
    expect(command).toBeDefined();
    const [options, args] = command!.split('ghcr.io/documentdb/documentdb/documentdb-local:latest');
    expect(options).toContain('target=/run/secrets/documentdb,readonly');
    expect(options).toContain('-e PASSWORD_FILE=/run/secrets/documentdb');
    expect(options).not.toContain('-e PASSWORD=');
    expect(args).toContain('--init-data true');
  });

  it('separates gateway metrics from usage reporting and documents the working log flag', () => {
    const docker = getArticleByPath('getting-started', ['docker'])!.content;
    expect(docker).toContain('-e DOCUMENTDB_USAGE_TELEMETRY=false');
    expect(docker).toContain('--enable-telemetry true');
    expect(docker).toContain('OTEL_METRICS_ENABLED=true');
    expect(docker).toContain('OTEL_EXPORTER_OTLP_ENDPOINT');
    expect(docker).toContain('http://localhost:4317');
    for (const guide of [docker, getArticleByPath('getting-started', [])!.content]) {
      expect(guide).toContain('--log-level debug');
      expect(guide).not.toMatch(/--log-level.*(?:no-op|does not currently)/);
    }
  });

  it('keeps executable local Docker recipes on loopback with explicit credentials', async () => {
    const quickStarts = [
      'docker',
      'vscode-quickstart',
      'nodejs-setup',
      'python-setup',
      'mongo-shell-quickstart',
    ];

    for (const slug of quickStarts) {
      const article = getArticleByPath('getting-started', [slug]);
      if (!article) {
        throw new Error(`Missing curated article getting-started/${slug}`);
      }

      const dockerBlocks = getCodeBlocks(article.content, 'bash').filter(
        (block) =>
          block.includes('docker run') &&
          block.includes('ghcr.io/documentdb/documentdb/documentdb-local'),
      );

      expect(dockerBlocks.length, slug).toBeGreaterThan(0);
      for (const block of dockerBlocks) {
        expect(block, slug).toContain('-p 127.0.0.1:10260:10260');
        expect(block, slug).not.toContain('-p 10260:10260');
        expect(block, slug).not.toContain('--username');
        expect(block, slug).not.toContain('--password');
      }
    }

    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    const articleSource = await readFile(
      fileURLToPath(new URL('../app/services/articleService.ts', import.meta.url)),
      'utf8',
    );
    const packagePageSource = await readFile(
      fileURLToPath(new URL('../app/packages/page.tsx', import.meta.url)),
      'utf8',
    );

    expect(articleSource).toContain(
      "  ghcr.io/documentdb/documentdb/documentdb-local:latest \\\\\n  --init-data true",
    );
    expect(articleSource).toContain(
      '  -p 127.0.0.1:10260:10260 \\\\',
    );
    expect(packagePageSource).toContain(
      '  -p 127.0.0.1:10260:10260 \\\\',
    );
    expect(packagePageSource).toContain(
      "  -e USERNAME='<YOUR_USERNAME>' \\\\",
    );
    expect(packagePageSource).toContain(
      "  -e PASSWORD='<YOUR_PASSWORD>' \\\\",
    );
  });

  it('passes Node.js and Python credentials outside connection URIs', () => {
    const nodeGuide = getArticleByPath('getting-started', ['nodejs-setup']);
    const pythonGuide = getArticleByPath('getting-started', ['python-setup']);

    if (!nodeGuide || !pythonGuide) {
      throw new Error('Missing curated driver quick start');
    }

    const nodeBlocks = getCodeBlocks(nodeGuide.content, 'javascript');
    const nodeMain = nodeBlocks.find((block) =>
      block.includes('process.env.DOCUMENTDB_USERNAME'),
    );
    const nodeTrusted = nodeBlocks.find((block) =>
      block.includes('tlsCAFile'),
    );

    expect(nodeGuide.content).not.toContain(
      'mongodb://<YOUR_USERNAME>:<YOUR_PASSWORD>',
    );
    expect(nodeMain).toContain('process.env.DOCUMENTDB_PASSWORD');
    expect(nodeMain).toContain('if (!username || !password)');
    expect(nodeMain).toContain('auth: { username, password }');
    expect(nodeMain).toContain('authSource: "admin"');
    expect(nodeMain).toContain('new MongoClient(uri, options)');
    expect(nodeTrusted).toContain('auth: { username, password }');
    expect(nodeTrusted).toContain('authSource: "admin"');
    expect(nodeTrusted).not.toContain('<YOUR_PASSWORD>');

    const pythonBlocks = getCodeBlocks(pythonGuide.content, 'python');
    const pythonMain = pythonBlocks.find((block) =>
      block.includes('os.environ.get("DOCUMENTDB_USERNAME")'),
    );
    const pythonTrusted = pythonBlocks.find((block) =>
      block.includes('tlsCAFile'),
    );

    expect(pythonGuide.content).not.toContain(
      'mongodb://<YOUR_USERNAME>:<YOUR_PASSWORD>',
    );
    expect(pythonMain).toContain('os.environ.get("DOCUMENTDB_PASSWORD")');
    expect(pythonMain).toContain('if not username or not password:');
    expect(pythonMain).toContain('username=username');
    expect(pythonMain).toContain('password=password');
    expect(pythonTrusted).toContain('username=username');
    expect(pythonTrusted).toContain('password=password');
    expect(pythonTrusted).not.toContain('<YOUR_PASSWORD>');

    const nodeDockerBlock = getCodeBlocks(nodeGuide.content, 'bash').find(
      (block) => block.includes('docker run'),
    );
    const pythonDockerBlock = getCodeBlocks(pythonGuide.content, 'bash').find(
      (block) => block.includes('docker run'),
    );

    for (const content of [nodeGuide.content, pythonGuide.content]) {
      const block = getCodeBlocks(content, 'bash').find(
        (value) => value.includes('export DOCUMENTDB_USERNAME='),
      );
      expect(block).toContain("export DOCUMENTDB_USERNAME='<YOUR_USERNAME>'");
      expect(block).toContain("export DOCUMENTDB_PASSWORD='<YOUR_PASSWORD>'");
      expect(content.indexOf('## Set your client credentials')).toBeLessThan(
        content.indexOf('## Optional: start a Docker instance'),
      );
    }

    for (const block of [nodeDockerBlock, pythonDockerBlock]) {
      expect(block).toContain("export DOCUMENTDB_USERNAME='<YOUR_USERNAME>'");
      expect(block).toContain("export DOCUMENTDB_PASSWORD='<YOUR_PASSWORD>'");
      expect(block).toContain(
        '${DOCUMENTDB_USERNAME:?Set DOCUMENTDB_USERNAME}',
      );
      expect(block).toContain(
        '${DOCUMENTDB_PASSWORD:?Set DOCUMENTDB_PASSWORD}',
      );
    }
  });

  it('keeps Package Finder advanced hints linked and version-agnostic', async () => {
    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    const source = await readFile(
      fileURLToPath(new URL('../app/packages/page.tsx', import.meta.url)),
      'utf8',
    );

    expect(source).toContain('href="/docs/linux-packages#unattended-setup"');
    expect(source).toContain('--load-sample-data</code> to seed the{" "}');
    expect(source).toContain('individual subpackages can carry');
    expect(source).not.toContain('and the gateway are');
  });
});

describe('manual extension upgrade SQL', () => {
  it.each([
    ['the operations guide', () => linuxPackagesOperationsContent],
    ['PACKAGE-INSTALL.md', () => fs.readFileSync(fileURLToPath(new URL('../PACKAGE-INSTALL.md', import.meta.url)), 'utf8')],
  ])('restarts PostgreSQL, updates every extension in one transaction and gates the gateway in %s', (_name, read) => {
    const text = read();
    const command = text.match(/sudo systemctl restart documentdb-postgresql@18\.service &&\nsudo -u documentdb-local psql[\s\S]*?documentdb-gateway-local@18\.service/)?.[0];
    expect(command).toBeDefined();
    expect(command).toContain('-X -1 -v ON_ERROR_STOP=1');
    // A later -v ON_ERROR_STOP or ON_ERROR_ROLLBACK would undo the error gate.
    expect(command!.match(/ON_ERROR_STOP/g)).toHaveLength(1);
    expect(command).not.toContain('ON_ERROR_ROLLBACK');
    expect(command).toContain('-p 9718 -d postgres \\\n');
    // Exactly the four statements: no COMMIT/BEGIN of its own to split the transaction.
    expect(command!.match(/ -c '/g)).toHaveLength(4);
    expect(command).not.toMatch(/BEGIN|COMMIT|ROLLBACK/);
    const order = [
      "-c 'ALTER EXTENSION documentdb_core UPDATE;'",
      "-c 'ALTER EXTENSION documentdb UPDATE;'",
      "-c 'CREATE EXTENSION IF NOT EXISTS documentdb_extended_rum CASCADE;'",
      "-c 'ALTER EXTENSION documentdb_extended_rum UPDATE;' &&\nsudo systemctl start",
    ].map((part) => command!.indexOf(part));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // The preload check comes before the transaction, which can't detect a missing preload.
    expect(text.indexOf('SHOW shared_preload_libraries;')).toBeGreaterThan(-1);
    expect(text.indexOf('SHOW shared_preload_libraries;')).toBeLessThan(text.indexOf(command!));
    // The old separate-statement form committed each ALTER on its own.
    expect(text).not.toMatch(/^ALTER EXTENSION documentdb_core UPDATE;$/m);
    expect(text).toMatch(/only in\s+the `postgres` database/);
    // Setup repoints the gateway at `postgres`, so a gateway on another database must not re-run it.
    expect(text).toMatch(/If your gateway uses another database, take the manual route below\./);
    expect(text).toMatch(/If it uses another database, add the library to\s+`shared_preload_libraries`[\s\S]*?setup would point the\s+gateway back at `postgres`/);
  });
});

describe('finishing a package upgrade', () => {
  const guides = [linuxPackagesOperationsContent, readRepoFile('PACKAGE-INSTALL.md')];
  const upgrades = guides.map((text) => text.match(/^## Upgrading.*$[\s\S]*?(?=^## )/m)![0]);

  it('uses the same package and finish steps in both guides', () => {
    const steps = upgrades.map((text) => text.split('Hosts already on `latest`')[1].split('**Manual extension updates.**')[0]);
    expect(steps[0]).toBe(steps[1]);
    const blocks = getCodeBlocks(steps[0], 'bash');
    expect(blocks[0]).toContain('sudo apt update &&\nsudo apt upgrade\n');
    expect(blocks[0]).toMatch(/^sudo dnf upgrade$/m);
    expect(steps[0]).not.toContain('--only-upgrade');
    expect(blocks).toContain(
      'sudo systemctl restart documentdb-local@18.target &&\n' +
      "sudo documentdb-setup --pg-version 18 --data-dir '/var/lib/documentdb-local/18/data' --pg-port 9718 --yes",
    );
    expect(steps[0]).toMatch(/`--no-enable`, run\s+`sudo systemctl restart documentdb-postgresql@18\.service`/);
    expect(steps[0]).toContain('`pg_ctl` restart command');
    for (const upgrade of upgrades) {
      expect(upgrade).toContain('sudo documentdb-setup --target-postgres-instance 18/main --yes');
      expect(upgrade).not.toMatch(/documentdb-setup[^\n]*--admin-user/);
      expect(upgrade.replace(/\s+/g, ' ')).toContain('keeps the admin users and their passwords');
    }
  });

  it.each(upgrades)('explains the unattended conffile choice and its effect on telemetry in guide %#', (upgrade) => {
    const text = upgrade.replace(/\s+/g, ' ');
    expect(text).toContain('/etc/documentdb/gateway/SetupConfiguration.json');
    expect(text).toContain('end of file on stdin at conffile prompt');
    expect(text).toContain('-o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold');
    expect(text).toContain('.dpkg-dist');
    expect(text).toContain('sudo dpkg --force-confold --configure -a');
    expect(text).toContain('%config(noreplace)');
    expect(text).toContain('/etc/documentdb/local/<major>/gateway.env');
    expect(text).toContain('`TelemetryOptions.Metrics.Enabled=false`, `OTEL_METRICS_ENABLED=true` has no effect');
    expect(text).toContain('OTEL_TRACES_ENABLED=true');
    expect(text).toContain('OTEL_EXPORTER_OTLP_ENDPOINT');
  });
});

describe('docs-owned article normalization', () => {
  const articlePath = (file: string) => path.join(process.cwd(), 'articles', file);
  const local = articlePath('documentdb-local/index.md');
  const articles = new Map<string, string>();

  beforeEach(() => {
    articles.clear();
    articles.set(local, readRepoFile('tests/fixtures/documentdb-local/index.md'));
    const existsSync = fs.existsSync;
    const readFileSync = fs.readFileSync;
    vi.spyOn(fs, 'existsSync').mockImplementation((file) => articles.has(file.toString()) || existsSync(file));
    vi.spyOn(fs, 'readFileSync').mockImplementation((file, options) =>
      articles.get(file.toString()) ?? readFileSync(file, options),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('serves the DocumentDB Local page as the docs repo wrote it', () => {
    const article = getArticleByPath('documentdb-local', []);
    expect(article?.content).toContain('## Built-in sample data');
    expect(article?.content).not.toMatch(/## (Container image tags|Data initialization)/);
    expect(article?.content).not.toContain('on a fresh volume');
    expect(article?.content).not.toContain('This reference describes 1.2');
  });

  it('separates the latest image from the pinned 1.2 reference while the old alias is present', () => {
    const markdown = articles.get(local) + '\n`latest` and `1.2` point to the PostgreSQL 17 image.\n';
    articles.set(local, markdown);
    const content = getArticleByPath('documentdb-local', [])!.content;
    expect(content).toContain('This reference describes 1.2');
    expect(content).toContain('[Docker Quick Start](/docs/getting-started/docker)');
    expect(content).not.toContain('`latest` and `1.2`');
    expect(content).toContain('`1.2` points to the PostgreSQL 17 image.');
    expect(content).toContain('## Built-in sample data');

    const updated = markdown.replaceAll('1.2', '1.3');
    articles.set(local, updated);
    expect(getArticleByPath('documentdb-local', [])!.content).toContain('`latest` and `1.3` point to');
  });

  it.each([
    ['configuration', 'This page covers the most commonly adjusted settings in DocumentDB 1.2.'],
    ['functions', '> **This page describes DocumentDB 1.2**.'],
  ])('clarifies the 1.3 defaults only for the old %s reference', (file, intro) => {
    const source = articlePath(`postgres-api/${file}.md`);
    articles.set(source, intro);
    const content = getArticleByPath('postgres-api', [file])!.content;
    expect(content).toContain(intro);
    expect(content).toContain('`documentdb.enablePreImages` and `documentdb.enableCompactVacuumFull` default to `on`');
    expect(content).toContain('blocks reads and writes');
    expect(content.includes('TelemetryOptions')).toBe(file === 'configuration');

    const updated = intro.replace('1.2', '1.3');
    articles.set(source, updated);
    expect(getArticleByPath('postgres-api', [file])!.content).toBe(updated);
  });
});

describe('release channels', () => {
  const { latest, stable } = FALLBACK_RELEASES;
  const installer = 'curl -fsSLo documentdb-install.sh https://documentdb.io/install.sh &&\nsudo sh documentdb-install.sh';
  const docs = (): [string, string][] => [
    ['the quick start', linuxPackagesGuideContent],
    ['PACKAGE-INSTALL.md', readRepoFile('PACKAGE-INSTALL.md')],
  ];
  const switchSection = (text: string) => text.match(/^## Switch from `stable` to `latest`\n[\s\S]*?(?=^## )/m)?.[0];

  it.each(docs())('leads %s with the plain installer and offers --stable and --version as options', (_name, text) => {
    const block = text.indexOf('```sh\n' + installer + '\n```');
    expect(block).toBeGreaterThan(-1);
    expect(text).toMatch(new RegExp(`installs (?:the current release \\()?${latest.tagName}\\)? from the \`latest\` channel`));
    const stableOption = text.match(/^- `--stable`: .*(?:\n {2}.*)*/m)?.[0] ?? '';
    const pinnedOption = text.match(/^- `--version 1\.0\.0`: .*(?:\n {2}.*)*/m)?.[0] ?? '';
    expect(stableOption).toContain(stable.tagName);
    expect(pinnedOption.replace(/\s+/g, ' ')).toContain('the package manager never upgrades it');
    expect(text.indexOf(stableOption)).toBeGreaterThan(block);
    expect(text.indexOf(pinnedOption)).toBeGreaterThan(block);
    const prose = text.replace(/\s+/g, ' ');
    expect(prose).toContain('the channel this host already follows, otherwise `latest`');
    expect(prose).toContain('never rewrites the repository file');
    expect(prose).toContain('Rerun with `--version latest`');
    expect(prose).toContain('Removing the file to switch channels works only before installation');
    expect(prose).toContain('--yes --accept-external-listen --admin-password-file');
    expect(prose).toContain('`--packages-only` to skip setup');
    expect(prose).toContain('reports status without upgrading packages or changing credentials');
    expect(prose).toContain('left data in the default directory, `install.sh` stops');
    expect(prose).not.toMatch(/(?:documentdb-)?install\.sh --(?:restore|confirm-destroy)/);
    // RCs exist only for disposable testing, so the pages do not offer them.
    expect(text).not.toMatch(/--version [^\s`]*rc/i);
  });

  it.each([linuxPackagesOperationsContent, readRepoFile('PACKAGE-INSTALL.md')])(
    'distinguishes preserved setup state from reuse after a purge in guide %#', (guide) => {
      const text = guide.replace(/\s+/g, ' ');
      expect(text).toContain('Reinstalling re-enables `documentdb-local@18.target` only if it was enabled before removal');
      expect(text).toContain('Purging keeps the `documentdb-gateway` system account');
      expect(text).toContain('| `apt remove documentdb-18` | kept | kept |');
      expect(text).toContain('| `documentdb-setup --restore --pg-version 18` | removed | kept |');
      expect(text).toContain('| `apt purge documentdb-18` or `dnf remove documentdb-18` | removed | kept |');
      expect(text).toContain('| `documentdb-local-reset --pg-version 18 --confirm-destroy` | removed | **deleted** |');
      expect(text).toContain("Reuse the existing data in /var/lib/documentdb-local/18/data: its databases are kept and the password of 'admin' is set to the one given now. Continue? [y/N]");
      expect(text).toContain('running without a TTY aborts setup');
      expect(text).toContain('`--yes` accepts reuse with a warning');
    },
  );

  it.each([linuxPackagesOperationsContent, readRepoFile('PACKAGE-INSTALL.md')])(
    'shows the packaged gateway version and requires the per-major package in guide %#', (guide) => {
      expect(guide).toContain(`documentdb-gateway --version        # DocumentDB version (${latest.metaVersion} on latest)`);
      expect(guide).toContain('The documentdb-17 package is not installed. Install it first (sudo apt install documentdb-17)');
      expect(guide).not.toContain('documentdb.control is missing');
    },
  );

  it('keeps the plain installer on the 1.0 page and names the 1.0.0 pin beside it', () => {
    const source = readRepoFile('app/v1/page.tsx');
    expect(source).toContain('const installerCommand = `' + installer + '`;');
    const note = source.slice(source.indexOf('<CommandSnippet command={installerCommand}')).replace(/\s+/g, ' ');
    expect(note).toContain('the newest release from the <code>latest</code> channel');
    expect(note).toContain('<code>--version 1.0.0</code> for exactly 1.0.0, which apt and dnf never upgrade');
    expect(note).toContain('<code>--stable</code> for the <code>stable</code> channel');
  });

  it.each(docs())('uses latest in the manual commands of %s and says in one line how stable differs', (_name, text) => {
    const commands = getCodeBlocks(text, 'bash').join('\n');
    expect(commands).toContain('https://documentdb.io/deb latest ubuntu24"');
    expect(commands).toContain("'baseurl=https://documentdb.io/rpm/latest/rhel9'");
    expect(commands).not.toContain('https://documentdb.io/deb stable');
    expect(commands).not.toContain("'baseurl=https://documentdb.io/rpm/rhel9'");
    const stableBaseurl = buildRpmInstallCommand('rocky9', 'auto', '18', 'stable').match(/baseurl=[^']+/)?.[0];
    expect(text.replace(/\s+/g, ' ')).toContain(
      `These commands use the \`latest\` channel. For \`stable\` (${stable.tagName}), write \`stable\` in place of \`latest\` in the DocumentDB APT line, or use \`${stableBaseurl}\` on EL9.`,
    );
  });

  it('pins documentdb-18 to the latest DEB and RPM package versions', () => {
    const guide = readRepoFile('PACKAGE-INSTALL.md');
    expect(guide).toContain(`sudo apt install documentdb-18=${latest.metaVersion}\n`);
    expect(guide).toContain(`sudo dnf install documentdb-18-${latest.metaRpmVersion}\n`);
  });

  it('installs from latest on /packages and shows stable from its own feed', () => {
    const source = readRepoFile('app/packages/page.tsx');
    expect(source).toContain('useReleaseInfo("latest")');
    expect(source).toContain('useReleaseInfo("stable")');
    expect(source).toMatch(/buildAptInstallCommand\(packages\.target, packages\.arch, packages\.pg\)/);
    expect(source).toMatch(/buildRpmInstallCommand\(packages\.target, packages\.arch, packages\.pg\)/);
    expect(source).toContain('<code className="text-gray-300">stable</code> ({stableRelease.tagName})');
    expect(source).toContain(buildRpmInstallCommand('rocky9', 'auto', '18', 'stable').match(/baseurl=[^']+/)?.[0]);
    expect(source).toContain('href="/docs/getting-started/packages#clean-host-installer"');
  });

  it.each(docs().concat([['the operations guide', linuxPackagesOperationsContent]]))(
    'never pairs stable with a release other than its own in %s',
    (_name, text) => {
      const versions = Array.from(text.matchAll(/`stable`[^.\n]*?(v?\d+\.\d+(?:\.\d+|-\d+)?)/g), (m) => m[1]);
      for (const version of versions) {
        expect([stable.tagName, stable.metaVersion]).toContain(version);
      }
    },
  );

  it('puts the same one-way switch note after the upgrade steps in both copies', () => {
    const operations = switchSection(linuxPackagesOperationsContent);
    const packageInstall = readRepoFile('PACKAGE-INSTALL.md');
    expect(operations).toBeDefined();
    expect(switchSection(packageInstall)).toBe(operations);
    expect(linuxPackagesOperationsContent.indexOf(operations!)).toBeGreaterThan(
      linuxPackagesOperationsContent.indexOf('## Upgrading'),
    );
    const text = operations!.replace(/\s+/g, ' ');
    expect(text).toContain('This is one-way: 1.0 does not run correctly on data that 1.3 has updated');
    expect(operations).toContain('[finish the upgrade](#finish-the-upgrade)');
    for (const guide of [linuxPackagesOperationsContent, packageInstall]) {
      expect(guide).toContain('### Finish the upgrade');
    }
    expect(operations).not.toMatch(/documentdb-setup[^\n]*--admin-user/);
    expect(operations).toContain('sudo apt upgrade');
    expect(operations).toContain('sudo dnf upgrade');
    // Both upgrade sections link to it.
    for (const upgrade of [linuxPackagesOperationsContent, packageInstall]) {
      expect(upgrade).toContain('[switch it to `latest`](#switch-from-stable-to-latest)');
    }
  });

  it('switches every stable definition to the latest one with the documented commands', () => {
    const edits = switchSection(linuxPackagesOperationsContent)!.split('\n').filter((line) => line.startsWith('sudo sed -i '));
    expect(edits).toHaveLength(2);
    const printed = (command: string) => {
      const start = command.indexOf("printf '%s\\n'");
      return execFileSync('sh', ['-c', command.slice(start, command.indexOf(' | sudo tee', start))], { encoding: 'utf8' });
    };
    const aptLine = (channel: 'latest' | 'stable') =>
      `${buildAptInstallCommand('ubuntu24', 'amd64', '18', channel).match(/echo "(deb [^"]*documentdb\.io[^"]*)"/)![1]}\n`;
    // What the 1.0 installer and install.sh --stable write; they differ from the site's RPM definition.
    const installerRpm = (baseurl: string) => ['[documentdb]', 'name=DocumentDB Repository', `baseurl=${baseurl}`,
      'enabled=1', 'gpgcheck=1', 'repo_gpgcheck=1', 'gpgkey=file:///etc/pki/rpm-gpg/RPM-GPG-KEY-documentdb', ''].join('\n');
    const cases = [
      [edits[0], '/etc/apt/sources.list.d/documentdb.list', aptLine('stable'), aptLine('latest')],
      [edits[1], '/etc/yum.repos.d/documentdb.repo', printed(buildRpmInstallCommand('rocky9', 'auto', '18', 'stable')),
        printed(buildRpmInstallCommand('rocky9', 'auto', '18', 'latest'))],
      [edits[1], '/etc/yum.repos.d/documentdb.repo', installerRpm('https://documentdb.io/rpm/rhel9'),
        installerRpm('https://documentdb.io/rpm/latest/rhel9')],
    ];
    const dir = fs.mkdtempSync(path.join(tmpdir(), 'channel-switch-'));
    try {
      for (const [edit, target, before, after] of cases) {
        expect(edit).toContain(` ${target} &&`);
        const file = path.join(dir, path.basename(target));
        fs.writeFileSync(file, before);
        // -i.bak works with GNU and BSD sed; running it twice shows a rerun is harmless.
        const script = edit.replace('sudo sed -i ', 'sed -i.bak ').replace(` ${target} &&`, ' "$1"');
        execFileSync('sh', ['-c', `${script} && ${script}`, 'sh', file]);
        expect(fs.readFileSync(file, 'utf8')).toBe(after);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
