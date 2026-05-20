export default function ClauseChip({ text }: { text: string }) {
  return (
    <span className="inline-block bg-yellow-100 border border-yellow-300 rounded px-2 py-0.5 text-xs mr-1 mb-1">
      "{text}"
    </span>
  );
}
