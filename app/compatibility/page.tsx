import { getMetadata } from "../services/metadataService";
import CompatibilityDashboard from "./CompatibilityDashboard";
import { methodology, reportSource } from "./report";

export const metadata = getMetadata({
  title: "Integration Compatibility | DocumentDB",
  description: "See which drivers and frameworks have been tested against DocumentDB releases, with scenario coverage and links to the latest test runs.",
  path: "/compatibility/",
});

export default function CompatibilityPage() {
  return (
    <main className="min-h-screen bg-neutral-950 text-white">
      <header className="border-b border-neutral-800 bg-[radial-gradient(ellipse_at_top_right,#172554_0%,#0a0a0a_65%)]">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
          <p className="text-sm font-semibold tracking-widest text-blue-300 uppercase">DocumentDB Playground</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">Integration compatibility</h1>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-neutral-300">
            See which drivers and frameworks have been tested against DocumentDB releases.
            Results apply only to the versions, runtime profile, and scenarios shown.
          </p>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium">
            <a href={methodology} className="text-blue-300 underline underline-offset-4 hover:text-blue-200">
              Test methodology
            </a>
            <a href={reportSource} className="text-blue-300 underline underline-offset-4 hover:text-blue-200">
              Source report (JSON)
            </a>
          </div>
        </div>
      </header>
      <CompatibilityDashboard />
      <noscript>
        <p className="mx-auto max-w-7xl px-4 pb-8 text-neutral-300 sm:px-6 lg:px-8">
          JavaScript is required to load the latest results here.{" "}
          <a href={reportSource} className="text-blue-300 underline">View the report on GitHub</a>.
        </p>
      </noscript>
    </main>
  );
}
