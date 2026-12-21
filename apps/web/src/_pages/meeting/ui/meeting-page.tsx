import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MeetingDetails, MeetingSkeleton } from './meeting-details';

export const meetingMetadata: Metadata = {
  title: 'Meeting · Video meetings',
};

export function MeetingPage({ params }: PageProps<'/meetings/[id]'>) {
  return (
    <main className="flex flex-1 items-start justify-center p-6 sm:items-center">
      {/* The id is runtime data: it is read inside the boundary, so the shell stays static. */}
      <Suspense fallback={<MeetingSkeleton />}>
        {params.then(({ id }) => (
          <MeetingDetails id={id} />
        ))}
      </Suspense>
    </main>
  );
}
