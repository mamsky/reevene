import { socialIconPath } from "@/lib/social-icons";

export function SocialIcon({ platform, className = "h-5 w-5" }: { platform: string; className?: string }) {
  const path = socialIconPath(platform);

  if (!path) {
    return (
      <span aria-hidden="true" className="text-sm font-semibold uppercase">
        {platform.trim().slice(0, 1)}
      </span>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d={path} />
    </svg>
  );
}
