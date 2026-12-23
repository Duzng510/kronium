# Contributing

Read [AGENTS.md](AGENTS.md) first — it is the repo authority and this file only sequences the work.

1. Take a row from [docs/TASKS.md](docs/TASKS.md) and set it `DOING` with its branch name.
2. Copy [`docs/tasks/_TEMPLATE.md`](docs/tasks/_TEMPLATE.md) to `docs/tasks/TNNN-<kebab-slug>.md` and fill in
   the goal and the plan before writing code.
3. Branch `<type>/tNNN-<slug>` off `main`. One task, one branch, one PR.
4. Run the checks in [README.md](README.md) § The gate; paste their output into the task doc.
5. Open the PR and **stop** — the owner merges; only then does the row flip to `DONE` citing `main` @ sha.
