import { Avatar } from '@heroui/react';
import { getInitials, type UserName } from '../model/user-name';

interface UserAvatarProps {
  user: UserName;
  /** The initials are shown without it, while it loads and when it fails to load */
  imageUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Decorative, so hidden from screen readers: show the user's display name next
 * to it, or label the link or button around it.
 */
export function UserAvatar({
  user,
  imageUrl,
  size,
  className,
}: UserAvatarProps) {
  return (
    <Avatar aria-hidden="true" className={className} size={size}>
      {imageUrl ? (
        <Avatar.Image alt="" className="object-cover" src={imageUrl} />
      ) : null}
      <Avatar.Fallback>{getInitials(user)}</Avatar.Fallback>
    </Avatar>
  );
}
