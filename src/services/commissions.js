import { Commission } from "../models/Commission.js";
import { ConflictError, NotFoundError } from "../errors/AppError.js";

export async function decideCommission(id, actorId, decision, reason) {
  const update =
    decision === "APPROVED"
      ? {
          status: "APPROVED",
          approvedBy: actorId,
          approvedAt: new Date(),
        }
      : {
          status: "REJECTED",
          rejectedBy: actorId,
          rejectedAt: new Date(),
          rejectionReason: reason,
        };

  const commission = await Commission.findOneAndUpdate(
    { _id: id, status: "PENDING" },
    { $set: update },
    { new: true },
  );

  if (commission) {
    return commission;
  }

  const existing = await Commission.findById(id);
  if (!existing) {
    throw new NotFoundError("Commission not found");
  }
  throw new ConflictError(
    "This commission can no longer be changed",
    "INVALID_STATE",
  );
}
