/** Shows the moment a menu item or contact is pressed, so a slow page never looks like a missed click. */
export default function AdminLoading() {
  return (
    <div role="status" className="space-y-4">
      <p className="text-sm text-slate-600">Loading...</p>
      <div className="h-8 w-48 animate-pulse rounded-md bg-slate-200" />
      <div className="h-28 animate-pulse rounded-lg bg-slate-200/70" />
      <div className="h-64 animate-pulse rounded-lg bg-slate-200/70" />
    </div>
  );
}
