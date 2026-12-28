import type { PracticeDifficulty } from "../../generated/prisma/client.js";

export interface PracticeScenarioSeed {
  slug: string;
  title: string;
  prompt: string;
  context: string;
  difficulty: PracticeDifficulty;
}

export const practiceScenarioSeeds: PracticeScenarioSeed[] = [
  {
    slug: "professional-introduction",
    title: "Introduce yourself professionally",
    prompt:
      "Imagine you are meeting a new colleague. Introduce yourself, describe your role, and share one thing you enjoy about your work.",
    context: "Workplace communication",
    difficulty: "BEGINNER",
  },
  {
    slug: "project-you-are-proud-of",
    title: "Describe a project you are proud of",
    prompt:
      "Talk about a project you are proud of. Explain its goal, your contribution, one challenge, and what you learned.",
    context: "Job interview",
    difficulty: "INTERMEDIATE",
  },
  {
    slug: "solving-a-work-challenge",
    title: "Explain how you solved a work challenge",
    prompt:
      "Describe a difficult situation at work. Explain what happened, how you responded, and what you would do differently next time.",
    context: "Job interview",
    difficulty: "ADVANCED",
  },
];
