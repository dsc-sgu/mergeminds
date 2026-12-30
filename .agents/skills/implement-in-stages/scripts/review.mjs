import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function stages(tasks) {
  const result = ["architecture", "plan"];

  for (const [index] of tasks.entries()) {
    const id = index + 1;

    if (index > 0) {
      result.push(`select/${id}`);
    }

    for (const name of ["design", "scenarios", "tests", "implementation"]) {
      result.push(`${name}/${id}`);
    }
  }

  return [...result, "final", "done"];
}

function record(state, action, revision, text, args) {
  const { stage, status, history } = state;

  if (revision !== String(history.length) || !text?.trim()) {
    throw new Error("Укажите актуальную ревизию и непустую запись.");
  }

  const entry = { stage, action, text };
  const order = stages(state.tasks);
  const index = order.indexOf(stage);

  if (action === "reopen") {
    const [target] = args;

    if (!order.slice(0, index + 1).includes(target) || target === "done") {
      throw new Error("Можно вернуться только к текущему или пройденному этапу.");
    }

    entry.target = target;
    state.stage = target;
    state.status = "working";

    if (["architecture", "plan"].includes(target)) {
      state.tasks = [];
    }
  } else if (action === "submit" && status === "working") {
    if (stage === "plan") {
      if (!args.length || args.some((task) => !task.trim())) {
        throw new Error("Перечислите подзадачи по порядку.");
      }

      entry.tasks = args;
      state.tasks = args;
    }

    state.status = "waiting";
  } else if (action === "changes" && status === "waiting") {
    state.status = "working";
  } else if (action === "approve" && status === "waiting") {
    state.stage = order[index + 1];
    state.status = state.stage === "done" ? "complete" : "working";
  } else if (action !== "note") {
    throw new Error(`Недопустимое действие ${action} для ${stage} (${status}).`);
  }

  history.push(entry);
}

function main([issue, action = "show", revision, text, ...args]) {
  if (!/^[1-9]\d*$/.test(issue)) {
    throw new Error("Нужен номер тикета без #.");
  }

  const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
    encoding: "utf8",
  }).trim();
  const directory = join(common, "implement-in-stages");
  const path = join(directory, `${issue}.json`);
  const state = existsSync(path)
    ? JSON.parse(readFileSync(path, "utf8"))
    : { stage: "architecture", status: "working", tasks: [], history: [] };

  if (action !== "show") {
    record(state, action, revision, text, args);
    mkdirSync(directory, { recursive: true });
    const temp = `${path}.${process.pid}.tmp`;

    writeFileSync(temp, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
    renameSync(temp, path);
  }

  console.log(JSON.stringify({ path, revision: state.history.length, ...state }, null, 2));
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
