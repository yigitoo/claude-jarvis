import { beforeAll, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NoProjects } from "./NoProjects";

function renderIt() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NoProjects />
    </QueryClientProvider>,
  );
}

// jsdom has <dialog> but not its modal API.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
});

describe("NoProjects (first run)", () => {
  it("says what a project is and how to allow an existing folder", () => {
    renderIt();
    expect(screen.getByText("No projects yet")).toBeInTheDocument();
    expect(screen.getByText(/Projects are the folders Jarvis may work in/)).toBeInTheDocument();
    expect(screen.getByText("jarvis workspace add <folder>")).toBeInTheDocument();
  });

  it("opens the new project sheet from its button", async () => {
    renderIt();
    await userEvent.click(screen.getByRole("button", { name: "New project" }));
    expect(screen.getByRole("textbox", { name: "Name" })).toBeInTheDocument();
    expect(screen.getByText("New project on this computer")).toBeInTheDocument();
  });
});
