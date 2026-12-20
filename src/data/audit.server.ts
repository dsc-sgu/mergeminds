export type CreationAudit = {
  createdAt: Date;
  createdBy: bigint;
};

export type UpdateAudit = {
  updatedAt: Date;
  updatedBy: bigint;
};
