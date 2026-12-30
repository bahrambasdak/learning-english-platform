export type CefrEstimate = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type PrimaryLearningGoal =
  | "TECHNICAL_INTERVIEW"
  | "PROJECT_EXPLANATION"
  | "PROFESSIONAL_MEETING"
  | "REMOTE_WORK"
  | "EVERYDAY_COMMUNICATION";

export interface UserProfile {
  id: string;
  currentLevelEstimate: CefrEstimate | null;
  targetLevel: CefrEstimate | null;
  primaryGoal: PrimaryLearningGoal | null;
  updatedAt: Date;
}

export interface ProfileRepository {
  getProfile(userId: string): Promise<UserProfile | null>;
  upsertProfile(
    userId: string,
    input: {
      currentLevelEstimate?: CefrEstimate;
      targetLevel?: CefrEstimate;
      primaryGoal?: PrimaryLearningGoal;
    },
  ): Promise<UserProfile>;
}

export interface ProfileServiceContract {
  getProfile(userId: string): Promise<UserProfile>;
  updateProfile(
    userId: string,
    input: {
      currentLevelEstimate?: CefrEstimate;
      targetLevel?: CefrEstimate;
      primaryGoal?: PrimaryLearningGoal;
    },
  ): Promise<UserProfile>;
}

export class ProfileService implements ProfileServiceContract {
  constructor(private readonly repository: ProfileRepository) {}

  getProfile(userId: string): Promise<UserProfile> {
    return this.repository
      .getProfile(userId)
      .then((profile) =>
        profile ?? {
          id: userId,
          currentLevelEstimate: null,
          targetLevel: null,
          primaryGoal: null,
          updatedAt: new Date(0),
        },
      );
  }

  updateProfile(
    userId: string,
    input: {
      currentLevelEstimate?: CefrEstimate;
      targetLevel?: CefrEstimate;
      primaryGoal?: PrimaryLearningGoal;
    },
  ): Promise<UserProfile> {
    return this.repository.upsertProfile(userId, input);
  }
}
