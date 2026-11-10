import type { Bilingual } from "@/modules/academy/types";
import type { Role } from "@/modules/auth/roles";
import type { Avatar } from "@/modules/game/types";
import type { ReportReason } from "./rules";

export interface Member {
  uid: string;
  alias: string;
  bio: string;
  role: Role;
  /** Aparece en la lista de compañeros. */
  visible: boolean;
  /** Acepta invitaciones para practicar. */
  acceptsRequests: boolean;
  blocked: string[];
  status: "active" | "muted";
  mutedUntil: string | null;
  joinedAt: string | null;
}

/** Lo que otros ven de una persona: nunca el correo ni el nombre real. */
export interface PublicMember {
  uid: string;
  alias: string;
  bio: string;
  role: Role;
  avatar: Avatar | null;
  level: number;
  badges: string[];
}

export type PostKind = "post" | "achievement" | "challenge";

export interface Post {
  id: string;
  authorUid: string;
  text: string;
  kind: PostKind;
  badge: string | null;
  challengeId: string | null;
  status: "visible" | "hidden";
  hiddenReason: "reports" | "moderator" | null;
  reactionCount: number;
  commentCount: number;
  createdAt: string | null;
}

export interface Comment {
  id: string;
  postId: string;
  authorUid: string;
  text: string;
  status: "visible" | "hidden";
  createdAt: string | null;
}

export interface Challenge {
  id: string;
  title: Bilingual;
  prompt: Bilingual;
  example: string;
  status: "active" | "closed";
  answers: number;
  createdAt: string | null;
}

export type RequestStatus = "pending" | "accepted" | "declined" | "cancelled";

export interface PracticeRequest {
  id: string;
  from: string;
  to: string;
  message: string;
  status: RequestStatus;
  createdAt: string | null;
  respondedAt: string | null;
}

export interface Conversation {
  id: string;
  members: string[];
  lastText: string;
  lastFrom: string | null;
  lastAt: string | null;
  unread: Record<string, number>;
}

export interface ChatMessage {
  id: string;
  from: string;
  text: string;
  createdAt: string | null;
}

export type ReportType = "post" | "comment" | "user";

export interface Report {
  id: string;
  reporterUid: string;
  type: ReportType;
  targetId: string;
  postId: string | null;
  targetUid: string;
  reason: ReportReason;
  note: string;
  status: "open" | "resolved";
  createdAt: string | null;
}
