/** Общее описание хлебной крошки для чистых функций предметных модулей. */
export type Breadcrumb = {
  label: string;
  href: string;
};

export type NavigationLink = Breadcrumb & {
  icon?: "tasks" | "attempts" | "members" | "teachers" | "blocks" | "settings";
};

export type NavigationCourse = Breadcrumb & {
  id: string;
  emoji: string;
};

export type CourseBranchState =
  | { status: "pending" }
  | { status: "error"; retry: () => void }
  | {
      status: "ready";
      tasks: readonly NavigationLink[];
      sections: readonly NavigationLink[];
      refreshing: boolean;
    };
