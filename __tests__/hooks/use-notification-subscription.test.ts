import { describe, it, expect, vi, beforeEach } from "vitest";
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
  mockDisposeGraphQLWsClient,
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
    .mockImplementation((_event: string, handler: () => void) => {
      capturedState.connectedHandler = handler;
      return mockUnsubscribeConnected;
    });
  const mockSubscribe = vi
    .fn()
    .mockImplementation((_payload: unknown, sink: Sink) => {
      capturedState.sink = sink;
      return mockUnsubscribe;
    });
  const mockDisposeGraphQLWsClient = vi.fn();

  return {
    mockUnsubscribe,
    mockUnsubscribeConnected,
    mockOn,
    mockSubscribe,
    mockDisposeGraphQLWsClient,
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
  disposeGraphQLWsClient: mockDisposeGraphQLWsClient,
}));

import { useNotificationSubscription } from "@/hooks/use-notification-subscription";
import { getGraphQLWsClient, isConnected } from "@/lib/graphql/ws-client";
import { validateDocument } from "../helpers/schema-contract";

describe("useNotificationSubscription", () => {
  beforeEach(() => {
    capturedState.sink = null;
    capturedState.connectedHandler = null;

    mockOn.mockImplementation((_event: string, handler: () => void) => {
      capturedState.connectedHandler = handler;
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
    renderHook(() =>
      useNotificationSubscription({ enabled: false, person: null, onNotification: vi.fn(), onResync: vi.fn() }),
    );
    expect(getGraphQLWsClient).not.toHaveBeenCalled();
    expect(mockSubscribe).not.toHaveBeenCalled();
  });

  it("disposes WS client when disabled", () => {
    renderHook(() =>
      useNotificationSubscription({ enabled: false, person: null, onNotification: vi.fn(), onResync: vi.fn() }),
    );
    expect(mockDisposeGraphQLWsClient).toHaveBeenCalled();
  });

  it("subscribes when enabled", () => {
    renderHook(() =>
      useNotificationSubscription({ enabled: true, person: "a", onNotification: vi.fn(), onResync: vi.fn() }),
    );
    expect(getGraphQLWsClient).toHaveBeenCalled();
    expect(mockSubscribe).toHaveBeenCalled();
  });

  it("subscribes with a query that validates against the schema and selects AddedToGameNotification", () => {
    renderHook(() =>
      useNotificationSubscription({ enabled: true, person: "a", onNotification: vi.fn(), onResync: vi.fn() }),
    );
    const { query } = mockSubscribe.mock.calls[0][0] as { query: string };
    expect(validateDocument(query)).toEqual([]);
    expect(query).toContain(
      "... on AddedToGameNotification { game { id sportType startDate startDay } addedBy { id username displayName } }",
    );
  });

  it("does not dispose WS client when enabled", () => {
    renderHook(() =>
      useNotificationSubscription({ enabled: true, person: "a", onNotification: vi.fn(), onResync: vi.fn() }),
    );
    expect(mockDisposeGraphQLWsClient).not.toHaveBeenCalled();
  });

  it("unsubscribes on unmount", () => {
    const { unmount } = renderHook(() =>
      useNotificationSubscription({ enabled: true, person: "a", onNotification: vi.fn(), onResync: vi.fn() }),
    );
    unmount();
    expect(mockUnsubscribe).toHaveBeenCalled();
    expect(mockUnsubscribeConnected).toHaveBeenCalled();
  });

  it("calls onNotification when event is received", () => {
    const onNotification = vi.fn();
    renderHook(() =>
      useNotificationSubscription({ enabled: true, person: "a", onNotification, onResync: vi.fn() }),
    );
    const mockNotification = {
      __typename: "GameStartedNotification",
      id: "n1",
      isRead: false,
      createdDate: "2026-03-16T10:00:00Z",
      game: { id: "1", sportType: "BASKETBALL" },
    };
    act(() => {
      capturedState.sink?.next({
        data: { notificationEvents: { notification: mockNotification } },
      });
    });
    expect(onNotification).toHaveBeenCalledWith(mockNotification);
  });

  it("does not call onNotification when notification is missing from event", () => {
    const onNotification = vi.fn();
    renderHook(() =>
      useNotificationSubscription({ enabled: true, person: "a", onNotification, onResync: vi.fn() }),
    );
    act(() => {
      capturedState.sink?.next({ data: { notificationEvents: {} } });
    });
    expect(onNotification).not.toHaveBeenCalled();
  });

  it("shows nothing and does not resync when the notification is null without errors", () => {
    const onNotification = vi.fn();
    const onResync = vi.fn();
    renderHook(() =>
      useNotificationSubscription({ enabled: true, person: "a", onNotification, onResync }),
    );
    act(() => {
      capturedState.sink?.next({
        data: { notificationEvents: { notification: null } },
      });
    });
    expect(onNotification).not.toHaveBeenCalled();
    expect(onResync).not.toHaveBeenCalled();
  });

  it("resyncs instead of showing an event that arrived with errors", () => {
    const onNotification = vi.fn();
    const onResync = vi.fn();
    renderHook(() =>
      useNotificationSubscription({ enabled: true, person: "a", onNotification, onResync }),
    );
    act(() => {
      capturedState.sink?.next({
        data: {
          notificationEvents: {
            notification: {
              __typename: "GameStartedNotification",
              id: "n1",
              isRead: false,
              createdDate: "2026-03-16T10:00:00Z",
              game: null,
            },
          },
        },
        errors: [
          {
            message: "Internal error",
            path: ["notificationEvents", "notification", "game"],
          },
        ],
      });
    });
    expect(onNotification).not.toHaveBeenCalled();
    expect(onResync).toHaveBeenCalledTimes(1);
  });

  it("resyncs when an event with errors has no notification", () => {
    const onNotification = vi.fn();
    const onResync = vi.fn();
    renderHook(() =>
      useNotificationSubscription({ enabled: true, person: "a", onNotification, onResync }),
    );
    act(() => {
      capturedState.sink?.next({
        data: { notificationEvents: { notification: null } },
        errors: [
          {
            message: "Internal error",
            path: ["notificationEvents", "notification", "inviter"],
          },
        ],
      });
    });
    expect(onNotification).not.toHaveBeenCalled();
    expect(onResync).toHaveBeenCalledTimes(1);
  });

  it("does not call onNotification when data is missing", () => {
    const onNotification = vi.fn();
    renderHook(() =>
      useNotificationSubscription({ enabled: true, person: "a", onNotification, onResync: vi.fn() }),
    );
    act(() => {
      capturedState.sink?.next({});
    });
    expect(onNotification).not.toHaveBeenCalled();
  });

  it("disposes WS client when transitioning from enabled to disabled", () => {
    const { rerender } = renderHook(
      ({ enabled }) =>
        useNotificationSubscription({ enabled, person: "a", onNotification: vi.fn(), onResync: vi.fn() }),
      { initialProps: { enabled: true } },
    );
    rerender({ enabled: false });
    expect(mockDisposeGraphQLWsClient).toHaveBeenCalled();
  });

  it("does not call onResync on the initial connection", () => {
    const onResync = vi.fn();
    renderHook(() =>
      useNotificationSubscription({
        enabled: true,
        person: "a",
        onNotification: vi.fn(),
        onResync,
      }),
    );
    act(() => capturedState.connectedHandler?.());
    expect(onResync).not.toHaveBeenCalled();
  });

  it("calls onResync on the first new connection after it joined an open one", () => {
    vi.mocked(isConnected).mockReturnValueOnce(true);
    const onResync = vi.fn();
    renderHook(() => useNotificationSubscription({ enabled: true, person: "a", onNotification: vi.fn(), onResync }));

    act(() => capturedState.connectedHandler?.());

    expect(onResync).toHaveBeenCalledOnce();
  });

  it("calls onResync on subsequent connections", () => {
    const onResync = vi.fn();
    renderHook(() =>
      useNotificationSubscription({
        enabled: true,
        person: "a",
        onNotification: vi.fn(),
        onResync,
      }),
    );
    act(() => capturedState.connectedHandler?.());
    expect(onResync).not.toHaveBeenCalled();

    act(() => capturedState.connectedHandler?.());
    expect(onResync).toHaveBeenCalledTimes(1);
  });

  it("uses latest onNotification callback without resubscribing", () => {
    const firstCallback = vi.fn();
    const secondCallback = vi.fn();

    const { rerender } = renderHook(
      ({ onNotification }) =>
        useNotificationSubscription({ enabled: true, person: "a", onNotification, onResync: vi.fn() }),
      { initialProps: { onNotification: firstCallback } },
    );
    rerender({ onNotification: secondCallback });

    expect(mockSubscribe).toHaveBeenCalledTimes(1);

    const mockNotification = {
      __typename: "NewFollowerNotification",
      id: "n2",
      isRead: false,
      createdDate: "2026-03-16T10:00:00Z",
      follower: { id: "1", username: "alice", displayName: "Alice" },
    };
    act(() => {
      capturedState.sink?.next({
        data: { notificationEvents: { notification: mockNotification } },
      });
    });
    expect(firstCallback).not.toHaveBeenCalled();
    expect(secondCallback).toHaveBeenCalledWith(mockNotification);
  });
});
