import { Alert, Button } from '@heroui/react';

export function ProfileError({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert className="w-full" role="alert" status="danger">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>Could not load your profile.</Alert.Title>
        <Alert.Description>
          Check your connection and try again.
        </Alert.Description>
      </Alert.Content>
      <Button className="min-h-11" variant="danger-soft" onPress={onRetry}>
        Retry
      </Button>
    </Alert>
  );
}
