import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Player } from "@/components/player";
import { evenGame, fakeGame } from "./helpers/game";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const slider = () =>
  screen.getByRole("slider", { name: "Turn" }) as HTMLInputElement;

describe("Player", () => {
  it("plays 10 turns a second at 1x in quiet stretches, and 4 times that at 4x", () => {
    const onChange = vi.fn();
    render(
      <Player
        game={fakeGame(Array.from({ length: 1000 }, () => [50, 50]))}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    act(() => vi.advanceTimersByTime(1000));
    expect(slider().value).toBe("10");
    fireEvent.click(screen.getByRole("button", { name: "4x" }));
    act(() => vi.advanceTimersByTime(1000));
    expect(slider().value).toBe("50");
    expect(onChange).toHaveBeenLastCalledWith({
      turn: 50,
      playing: true,
      ended: false,
    });
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(onChange).toHaveBeenLastCalledWith({
      turn: 50,
      playing: false,
      ended: false,
    });
  });

  it("stops on the last turn and replays from the start", () => {
    render(<Player game={evenGame(10)} />);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    act(() => vi.advanceTimersByTime(2000));
    expect(slider().value).toBe("9");
    act(() => vi.advanceTimersByTime(100)); // it stops one step after the end
    fireEvent.click(screen.getByRole("button", { name: "Replay" }));
    expect(slider().value).toBe("0");
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("jumps with the slider and shows the score", () => {
    const onSeek = vi.fn();
    render(<Player game={evenGame(50)} onSeek={onSeek} />);
    fireEvent.change(slider(), { target: { value: "30" } });
    expect(onSeek).toHaveBeenCalledWith(30);
    expect(screen.getByTestId("score-red")).toHaveTextContent("35");
    expect(screen.getByText("Turn 30 of 49")).toBeInTheDocument();
  });

  it("stops at a moment and plays it slowly (4 turns a second) for 3 seconds", () => {
    render(<Player game={evenGame(500)} moments={new Set([30])} />);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    act(() => vi.advanceTimersByTime(3000));
    expect(slider().value).toBe("30");
    expect(screen.getByTestId("slow")).toHaveTextContent("Slow motion");
    act(() => vi.advanceTimersByTime(3000));
    expect(slider().value).toBe("42");
    act(() => vi.advanceTimersByTime(1000));
    expect(Number(slider().value)).toBeGreaterThanOrEqual(50);
    expect(screen.queryByTestId("slow")).toBeNull();
  });

  it("waits at turn 0 with a pre-game badge until it is ready", () => {
    const { rerender } = render(<Player game={evenGame(100)} ready={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    act(() => vi.advanceTimersByTime(3000));
    expect(slider().value).toBe("0");
    expect(screen.getByTestId("pregame")).toHaveTextContent("Pre-game show");
    rerender(<Player game={evenGame(100)} ready />);
    act(() => vi.advanceTimersByTime(1000));
    expect(slider().value).toBe("10");
    expect(screen.queryByTestId("pregame")).toBeNull();
  });

  it("says it ended by itself on the last turn, not paused", () => {
    const onChange = vi.fn();
    render(<Player game={evenGame(30)} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    act(() => vi.advanceTimersByTime(4000));
    expect(onChange).toHaveBeenLastCalledWith({
      turn: 29,
      playing: false,
      ended: true,
    });
  });
});
