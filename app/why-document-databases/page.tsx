import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import Markdown from "../components/Markdown";
import StructuredData, { articleStructuredData } from "../components/StructuredData";
import { headingAnchor } from "../lib/docsAnchors";
import { getMetadata } from "../services/metadataService";

const pagePath = "/why-document-databases/";
const description =
  "Understand when document databases fit, how open-source DocumentDB builds on PostgreSQL, and how APIs, licensing, and hosting shape your choices.";

export const metadata = getMetadata({
  title: "Why Document Databases? History, Benefits, and Trade-offs",
  description,
  path: pagePath,
  type: "article",
});

export default function WhyDocumentDatabasesPage() {
  const sourcePath = "content/why-document-databases.md";
  const content = fs.readFileSync(path.join(process.cwd(), sourcePath), "utf8");
  const title = content.match(/^# (.+)$/m)![1];
  const sections = [...content.matchAll(/^## (.+)$/gm)];
  const firstSection = sections[0]?.index ?? content.length;

  return (
    <main className="min-h-screen bg-gradient-to-br from-neutral-900 via-neutral-800 to-black">
      <StructuredData data={articleStructuredData({
        title,
        description,
        path: pagePath,
        breadcrumbs: [
          { name: "Home", path: "/" },
          { name: "Why document databases?", path: pagePath },
        ],
      })} />
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-16">
        <p className="mb-6 text-sm font-semibold uppercase tracking-widest text-blue-300">
          Document database fundamentals
        </p>
        <article className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-x-12">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <Markdown content={content.slice(0, firstSection)} sourcePath={sourcePath} />
          </div>
          <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <nav aria-label="Table of contents" className="rounded-lg border border-neutral-700 bg-neutral-900/50 p-5 lg:sticky lg:top-24">
              <p className="mb-4 font-semibold text-white">Table of contents</p>
              <ul className="space-y-3">
                {sections.map(([, section]) => (
                  <li key={section}>
                    <a
                      href={`#${headingAnchor(section)}`}
                      className="text-sm leading-relaxed text-gray-300 transition-colors hover:text-blue-300"
                    >
                      {section}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
          <div className="min-w-0 lg:col-start-1 lg:row-start-2">
            <Markdown content={content.slice(firstSection)} sourcePath={sourcePath} />
          </div>
        </article>
        <aside aria-labelledby="try-documentdb" className="mt-10 max-w-3xl rounded-lg border border-neutral-700 bg-neutral-900/50 p-6">
          <h2 id="try-documentdb" className="text-xl font-semibold text-white">Try DocumentDB</h2>
          <p className="mt-2 text-gray-300">Use the quickstart to run DocumentDB locally and try it with your own queries.</p>
          <div className="mt-4 flex flex-wrap items-center gap-6">
            <Link
              href="/docs/getting-started"
              className="rounded-md bg-blue-500 px-5 py-3 font-semibold text-white transition-colors hover:bg-blue-400"
            >
              Get started with DocumentDB
            </Link>
            <Link href="/packages" className="font-semibold text-blue-300 hover:text-blue-200">
              Install &amp; download
            </Link>
          </div>
        </aside>
      </div>
    </main>
  );
}
