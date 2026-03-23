export default function Privacy() {
  return (
    <div className="space-y-6">
      <div className="kb-hero p-6 shadow-sm">
        <h1 className="kb-title">Privacy policy</h1>
        <p className="mt-2 text-sm text-slate-600">
          How KudiBase collects and uses your information.
        </p>
      </div>

      <section className="kb-surface p-6 shadow-sm space-y-4 text-sm text-slate-600">
        <p>
          KudiBase stores your sales and inventory data securely in your workspace.
          We only use this data to provide app features such as reports and receipts.
        </p>
        <p>
          You control your business profile information and can update or remove it
          at any time in Settings.
        </p>
        <p>
          For support questions, reach out via the Help page.
        </p>
      </section>
    </div>
  );
}
