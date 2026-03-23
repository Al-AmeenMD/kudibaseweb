export default function LoadingState({ label = "Loading..." }) {
  return (
    <div className="kb-panel flex items-center justify-center border-dashed border-slate-300 px-6 py-16 text-slate-500">
      {label}
    </div>
  );
}
