class SearchHelper {
  static buildBookSearchFilter(searchParams) {
    const {
      search,
      category,
      author,
      publisher,
      course,
      minPrice,
      maxPrice,
      format,
      status = 'active',
      requiredOnly
    } = searchParams;

    const filter = { status };

    // Text search
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { isbn: { $regex: search, $options: 'i' } },
        { 'authors.name': { $regex: search, $options: 'i' } }
      ];
    }

    // Category filter
    if (category) {
      filter.categories = category;
    }

    // Author filter
    if (author) {
      filter.authors = author;
    }

    // Publisher filter
    if (publisher) {
      filter.publisher = publisher;
    }

    // Course filter
    if (course) {
      filter.courses = course;
    }

    // Price range filter
    if (minPrice || maxPrice) {
      filter.$or = [
        { 
          'price.discounted': { 
            $gte: Number(minPrice) || 0, 
            $lte: Number(maxPrice) || 999999 
          } 
        },
        { 
          'price.discounted': { $exists: false },
          'price.original': { 
            $gte: Number(minPrice) || 0, 
            $lte: Number(maxPrice) || 999999 
          } 
        }
      ];
    }

    // Format filter
    if (format) {
      filter['specifications.format'] = format;
    }

    // Required books only
    if (requiredOnly === 'true') {
      filter['academicInfo.isRequired'] = true;
    }

    return filter;
  }

  static buildUserSearchFilter(searchParams) {
    const {
      query,
      role,
      department,
      program,
      isActive,
      isVerified
    } = searchParams;

    const filter = {};

    // Text search
    if (query) {
      filter.$or = [
        { universityId: { $regex: query, $options: 'i' } },
        { email: { $regex: query, $options: 'i' } },
        { firstName: { $regex: query, $options: 'i' } },
        { lastName: { $regex: query, $options: 'i' } }
      ];
    }

    // Role filter
    if (role) {
      filter.role = role;
    }

    // Department filter
    if (department) {
      filter.department = department;
    }

    // Program filter
    if (program) {
      filter.program = { $regex: program, $options: 'i' };
    }

    // Active status filter
    if (isActive !== undefined) {
      filter.isActive = isActive === 'true';
    }

    // Verified status filter
    if (isVerified !== undefined) {
      filter.isVerified = isVerified === 'true';
    }

    return filter;
  }

  static buildOrderSearchFilter(searchParams) {
    const {
      status,
      paymentStatus,
      shippingStatus,
      startDate,
      endDate,
      userId,
      orderNumber
    } = searchParams;

    const filter = {};

    // Status filter
    if (status) {
      filter.status = status;
    }

    // Payment status filter
    if (paymentStatus) {
      filter['payment.status'] = paymentStatus;
    }

    // Shipping status filter
    if (shippingStatus) {
      filter['shipping.status'] = shippingStatus;
    }

    // Date range filter
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

    // User filter
    if (userId) {
      filter.user = userId;
    }

    // Order number filter
    if (orderNumber) {
      filter.orderNumber = { $regex: orderNumber, $options: 'i' };
    }

    return filter;
  }

  static buildSort(sortString, defaultSort) {
    if (!sortString) return defaultSort;

    const sortFields = sortString.split(',');
    const sortObject = {};

    sortFields.forEach(field => {
      const sortOrder = field.startsWith('-') ? -1 : 1;
      const fieldName = field.replace(/^-/, '');
      sortObject[fieldName] = sortOrder;
    });

    return sortObject;
  }

  static escapeRegex(text) {
    return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, '\\$&');
  }
}

module.exports = SearchHelper;