export default function PresenceDot({ online, className = "" }) {
  return (
    <span
      role="status"
      aria-label={online ? "Online" : "Offline"}
      title={online ? "Online" : "Offline"}
      className={`inline-block shrink-0 rounded-full ring-2 ring-white ${
        online ? "bg-emerald-500" : "bg-gray-400"
      } ${className}`}
    />
  );
}
