const paginationHelper = (currentPage, limit, totalCount) => {
  const current = parseInt(currentPage);
  const pageSize = parseInt(limit);
  const total = parseInt(totalCount);
  
  const totalPages = Math.ceil(total / pageSize);
  const hasNext = current < totalPages;
  const hasPrev = current > 1;
  
  return {
    current,
    pageSize,
    total,
    totalPages,
    hasNext,
    hasPrev,
    nextPage: hasNext ? current + 1 : null,
    prevPage: hasPrev ? current - 1 : null
  };
};

module.exports = { paginationHelper };