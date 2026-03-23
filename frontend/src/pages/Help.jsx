export default function Help() {
  return (
    <div className="space-y-6">
      <div className="kb-hero p-6 shadow-sm">
        <h1 className="kb-title">Help & support</h1>
        <p className="mt-2 text-sm text-slate-600">
          Find quick answers and get assistance.
        </p>
      </div>

      <section className="kb-surface p-6 shadow-sm space-y-4 text-sm text-slate-600">
        <div>
          <div className="text-sm font-semibold text-slate-900">Need help?</div>
          <p className="mt-1">
            If you have questions about setup, sales, or inventory, contact your admin.
          </p>
        </div>
        <div>
          <div className="text-sm font-semibold text-slate-900">WhatsApp reminders</div>
          <p className="mt-1">
            You can customize reminder messages in Settings under Business Profile.
          </p>
        </div>
        <div>
          <div className="text-sm font-semibold text-slate-900">Data exports</div>
          <p className="mt-1">
            Use the Backup & export section to download CSV copies of your data.
          </p>
        </div>
      </section>
    </div>
  );
}
