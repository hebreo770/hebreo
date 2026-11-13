"use client";

import { useActionState, useState } from "react";
import { ConfirmForm } from "@/components/ConfirmForm";
import { ROLES, type Role } from "@/modules/auth/roles";
import { formatMessage, type Messages } from "@/modules/i18n/format";
import type { ActionState } from "@/modules/users/actions";
import { changeRoleAction, setBlockedAction } from "./actions";

const initial: ActionState = { status: "idle" };
const ROLE_LABEL: Record<Role, string> = {
  student: "panel.roleStudent",
  teacher: "panel.roleTeacher",
  admin: "panel.roleAdmin",
};

export function UserActions(props: {
  uid: string;
  name: string;
  role: Role;
  blocked: boolean;
  messages: Messages;
}) {
  const m = props.messages;
  const [role, setRole] = useState<Role>(props.role);
  const [roleState, roleAction, rolePending] = useActionState(changeRoleAction, initial);
  const [blockState, blockAction, blockPending] = useActionState(setBlockedAction, initial);
  const error = roleState.status === "error" ? roleState.error : blockState.status === "error" ? blockState.error : undefined;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <ConfirmForm
          action={roleAction}
          hidden={{ uid: props.uid }}
          triggerLabel={m["users.changeRole"]}
          disabled={role === props.role || rolePending}
          title={m["users.confirmRoleTitle"]}
          text={formatMessage(m["users.confirmRoleText"], { name: props.name, role: m[ROLE_LABEL[role]] })}
          confirmLabel={m["common.confirm"]}
          cancelLabel={m["common.cancel"]}
        >
          <select
            name="role"
            aria-label={m["users.colRole"]}
            value={role}
            onChange={(event) => setRole(event.target.value as Role)}
            className="field-input min-h-10 w-auto py-1 text-sm"
          >
            {ROLES.map((option) => (
              <option key={option} value={option}>{m[ROLE_LABEL[option]]}</option>
            ))}
          </select>
        </ConfirmForm>
        <ConfirmForm
          action={blockAction}
          hidden={{ uid: props.uid, blocked: String(!props.blocked) }}
          triggerLabel={props.blocked ? m["users.unblock"] : m["users.block"]}
          triggerClassName={props.blocked ? "btn btn-ghost btn-small" : "btn btn-ghost btn-small text-danger-deep"}
          disabled={blockPending}
          title={props.blocked ? m["users.confirmUnblockTitle"] : m["users.confirmBlockTitle"]}
          text={formatMessage(props.blocked ? m["users.confirmUnblockText"] : m["users.confirmBlockText"], { name: props.name })}
          confirmLabel={m["common.confirm"]}
          cancelLabel={m["common.cancel"]}
        />
      </div>
      {error && <p role="alert" className="text-sm font-medium text-danger-deep">{m[error]}</p>}
    </div>
  );
}
