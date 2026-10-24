export function buildPagination({ page, limit, total }) {
  return {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
}

export function sortFromQuery(sort, allowlist, fallback = "-createdAt") {
  const requested = sort || fallback;
  const descending = requested.startsWith("-");
  const field = descending ? requested.slice(1) : requested;
  if (!allowlist.includes(field)) {
    return null;
  }
  return { [field]: descending ? -1 : 1 };
}
