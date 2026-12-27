import { Kind, parse, type SelectionSetNode } from "graphql";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

type Sink = {
  next: (value: unknown) => void;
  error: (error: unknown) => void;
  complete: () => void;
};

const {
  mockUnsubscribe,
  mockUnsubscribeConnected,
  mockOn,
  mockSubscribe,
  capturedState,
} = vi.hoisted(() => {
  const capturedState = {
    sink: null as Sink | null,
    connectedHandler: null as (() => void) | null,
  };

  const mockUnsubscribe = vi.fn();
  const mockUnsubscribeConnected = vi.fn();
  const mockOn = vi
    .fn()
    .mockImplementation((event: string, handler: () => void) => {
      if (event === "connected") capturedState.connectedHandler = handler;
      return mockUnsubscribeConnected;
    });
  const mockSubscribe = vi
    .fn()
    .mockImplementation((_payload: unknown, sink: Sink) => {
      capturedState.sink = sink;
      return mockUnsubscribe;
    });

  return {
    mockUnsubscribe,
    mockUnsubscribeConnected,
    mockOn,
    mockSubscribe,
    capturedState,
  };
});

vi.mock("@/lib/graphql/ws-client", () => ({
  isConnected: vi.fn(() => false),
  getGraphQLWsClient: vi.fn(() => ({
    subscribe: mockSubscribe,
    on: mockOn,
    dispose: vi.fn(),
  })),
}));

import { ChatEventsDocument } from "@/hooks/chat-events.generated";
import { useChatSubscription } from "@/hooks/use-chat-subscription";
import { getGraphQLWsClient, isConnected } from "@/lib/graphql/ws-client";

function fieldsAskedOnEachType(): Record<string, string[]> {
  const [operation] = parse(ChatEventsDocument).definitions;
  if (operation.kind !== Kind.OPERATION_DEFINITION) throw new Error("No operation");
  const [chatEvents] = operation.selectionSet.selections;
  if (chatEvents.kind !== Kind.FIELD) throw new Error("No field");
  const asked: Record<string, string[]> = {};
  const collect = (type: string, { selections }: SelectionSetNode) => {
    for (const selection of selections) {
      if (selection.kind === Kind.FIELD) (asked[type] ??= []).push(selection.name.value);
      if (selection.kind === Kind.INLINE_FRAGMENT) {
        collect(selection.typeCondition!.name.value, selection.selectionSet);
      }
    }
  };
  collect("ChatEvent", chatEvents.selectionSet!);
  return asked;
}

describe("useChatSubscription", () => {
  beforeEach(() => {
    capturedState.sink = null;
    capturedState.connectedHandler = null;

    mockOn.mockImplementation((event: string, handler: () => void) => {
      if (event === "connected") capturedState.connectedHandler = handler;
      return mockUnsubscribeConnected;
    });
    mockSubscribe.mockImplementation((_payload: unknown, sink: Sink) => {
      capturedState.sink = sink;
      return mockUnsubscribe;
    });
    (getGraphQLWsClient as ReturnType<typeof vi.fn>).mockReturnValue({
      subscribe: mockSubscribe,
      on: mockOn,
      dispose: vi.fn(),
    });
  });

  it("does not subscribe when disabled", () => {
    renderHook(() => useChatSubscription({ enabled: false, onEvent: vi.fn() }));
    expect(getGraphQLWsClient).not.toHaveBeenCalled();
    expect(mockSubscribe).not.toHaveBeenCalled();
  });

  it("subscribes when enabled", () => {
    renderHook(() => useChatSubscription({ enabled: true, onEvent: vi.fn() }));
    expect(getGraphQLWsClient).toHaveBeenCalled();
    expect(mockSubscribe).toHaveBeenCalled();
  });

  it("sends the typed document", () => {
    renderHook(() => useChatSubscription({ enabled: true, onEvent: vi.fn() }));

    expect(mockSubscribe.mock.calls[0]?.[0]).toEqual({
      operationName: "ChatEvents",
      query: ChatEventsDocument,
      variables: {},
    });
  });

  it("asks for an event's fields on its own type, and for no date of the event", () => {
    const { ChatEvent: onEveryEvent, ...onOneType } = fieldsAskedOnEachType();

    expect(onEveryEvent).toEqual(["__typename"]);
    expect(Object.values(onOneType).flat()).not.toContain("createdDate");
  });

  it("unsubscribes on unmount", () => {
    const { unmount } = renderHook(() =>
      useChatSubscription({ enabled: true, onEvent: vi.fn() }),
    );
    unmount();
    expect(mockUnsubscribe).toHaveBeenCalled();
  });

  it("cleans up connected listener on unmount", () => {
    const { unmount } = renderHook(() =>
      useChatSubscription({ enabled: true, onEvent: vi.fn() }),
    );
    unmount();
    expect(mockUnsubscribeConnected).toHaveBeenCalled();
  });

  it("calls onEvent when a valid event is received", () => {
    const onEvent = vi.fn();
    renderHook(() => useChatSubscription({ enabled: true, onEvent }));

    const mockEvent = {
      __typename: "ChatMessageSentEvent",
      chatRoomId: "room-1",
      chatRoom: null,
    };
    act(() => {
      capturedState.sink?.next({ data: { chatEvents: mockEvent } });
    });
    expect(onEvent).toHaveBeenCalledWith(mockEvent);
  });

  it("reads again instead of applying an event that came with errors", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const onEvent = vi.fn();
    const onReconnect = vi.fn();
    renderHook(() => useChatSubscription({ enabled: true, onEvent, onReconnect }));

    act(() => {
      capturedState.sink?.next({
        data: {
          chatEvents: { __typename: "ChatMessageSentEvent", chatRoomId: "room-1", chatRoom: null },
        },
        errors: [{ message: "Not loaded", path: ["chatEvents", "chatRoom"] }],
      });
    });

    expect(onEvent).not.toHaveBeenCalled();
    expect(onReconnect).toHaveBeenCalledOnce();
    expect(logged).toHaveBeenCalled();
  });

  it("does not call onEvent when data is null", () => {
    const onEvent = vi.fn();
    renderHook(() => useChatSubscription({ enabled: true, onEvent }));

    act(() => {
      capturedState.sink?.next({ data: null });
    });
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("does not call onReconnect on the initial connection", () => {
    const onReconnect = vi.fn();
    renderHook(() =>
      useChatSubscription({ enabled: true, onEvent: vi.fn(), onReconnect }),
    );
    act(() => capturedState.connectedHandler?.());
    expect(onReconnect).not.toHaveBeenCalled();
  });

  it("calls onReconnect on the first new connection after it joined an open one", () => {
    vi.mocked(isConnected).mockReturnValueOnce(true);
    const onReconnect = vi.fn();
    renderHook(() => useChatSubscription({ enabled: true, onEvent: vi.fn(), onReconnect }));

    act(() => capturedState.connectedHandler?.());

    expect(onReconnect).toHaveBeenCalledOnce();
  });

  it("calls onReconnect on subsequent connections", () => {
    const onReconnect = vi.fn();
    renderHook(() =>
      useChatSubscription({ enabled: true, onEvent: vi.fn(), onReconnect }),
    );
    act(() => capturedState.connectedHandler?.());
    expect(onReconnect).not.toHaveBeenCalled();

    act(() => capturedState.connectedHandler?.());
    expect(onReconnect).toHaveBeenCalledTimes(1);
  });

  it("does not throw when onReconnect is not provided", () => {
    renderHook(() => useChatSubscription({ enabled: true, onEvent: vi.fn() }));
    act(() => capturedState.connectedHandler?.());

    expect(() => {
      act(() => capturedState.connectedHandler?.());
    }).not.toThrow();
  });

  describe("when the server ends the subscription with an error", () => {
    const failed = [{ message: "Internal error" }];

    beforeEach(() => {
      vi.useFakeTimers();
      vi.spyOn(console, "error").mockImplementation(() => {});
      mockSubscribe.mockClear();
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it("subscribes again and reads what was missed", () => {
      const onReconnect = vi.fn();
      renderHook(() => useChatSubscription({ enabled: true, onEvent: vi.fn(), onReconnect }));
      act(() => capturedState.connectedHandler?.());
      vi.mocked(isConnected).mockReturnValueOnce(true);

      act(() => capturedState.sink?.error(failed));
      expect(onReconnect).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(2_000));

      expect(mockSubscribe).toHaveBeenCalledTimes(2);
      expect(onReconnect).toHaveBeenCalledOnce();
    });

    it("leaves the reading to the new connection when there is none", () => {
      const onReconnect = vi.fn();
      renderHook(() => useChatSubscription({ enabled: true, onEvent: vi.fn(), onReconnect }));
      act(() => capturedState.connectedHandler?.());

      act(() => capturedState.sink?.error(failed));
      act(() => vi.advanceTimersByTime(2_000));
      expect(onReconnect).not.toHaveBeenCalled();
      act(() => capturedState.connectedHandler?.());

      expect(onReconnect).toHaveBeenCalledOnce();
    });

    it("does not subscribe again after unmount", () => {
      const { unmount } = renderHook(() =>
        useChatSubscription({ enabled: true, onEvent: vi.fn() }),
      );

      act(() => capturedState.sink?.error(failed));
      unmount();
      act(() => vi.advanceTimersByTime(60_000));

      expect(mockSubscribe).toHaveBeenCalledTimes(1);
    });

    it("lets go of the ended subscription before it starts the next", () => {
      renderHook(() => useChatSubscription({ enabled: true, onEvent: vi.fn() }));
      mockUnsubscribe.mockClear();

      act(() => capturedState.sink?.error(failed));
      act(() => vi.advanceTimersByTime(2_000));

      expect(mockUnsubscribe).toHaveBeenCalledOnce();
    });

    it.each([
      ["stops after ten errors in a row", 50_000, 11],
      ["goes on when each subscription held for a minute", 110_000, 12],
    ])("%s", (_name, betweenErrorsMs, subscriptions) => {
      renderHook(() => useChatSubscription({ enabled: true, onEvent: vi.fn() }));

      for (let i = 0; i < 11; i++) {
        act(() => capturedState.sink?.error(failed));
        act(() => vi.advanceTimersByTime(betweenErrorsMs));
      }

      expect(mockSubscribe).toHaveBeenCalledTimes(subscriptions);
    });
  });
});
