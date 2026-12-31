import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

export function NothingHere({ text }: { text: string }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{text}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
}
