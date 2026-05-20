import type { Session } from "@/lib/types";

export default function NotificationCard({ session }: { session: Session }) {
  if (!session.notification) return null;
  return (
    <div className="border border-blue-200 bg-blue-50 rounded-md p-4">
      <div className="text-xs uppercase tracking-wide text-blue-700 mb-1">Fake SMS</div>
      <div className="font-medium mb-1">{session.notification.title}</div>
      <div className="text-sm whitespace-pre-line">{session.notification.body}</div>
    </div>
  );
}
