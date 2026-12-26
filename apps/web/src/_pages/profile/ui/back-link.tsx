import { buttonVariants } from '@heroui/react';
import NextLink from 'next/link';

interface BackLinkProps {
  href: '/' | '/profile';
  children: string;
}

export function BackLink({ href, children }: BackLinkProps) {
  return (
    <NextLink
      className={`${buttonVariants({ size: 'md', variant: 'tertiary' })} min-h-11`}
      href={href}
    >
      <svg
        aria-hidden="true"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        viewBox="0 0 24 24"
      >
        <path d="m15 18-6-6 6-6" />
      </svg>
      {children}
    </NextLink>
  );
}
