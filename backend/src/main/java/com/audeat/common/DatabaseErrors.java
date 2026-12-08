package com.audeat.common;

import org.hibernate.exception.ConstraintViolationException;
import org.hibernate.exception.ConstraintViolationException.ConstraintKind;
import org.springframework.dao.DataIntegrityViolationException;

/** Tells apart the database errors Spring reports as one exception type. */
public final class DatabaseErrors {

  private DatabaseErrors() {}

  /** Whether a row with the same unique value exists, e.g. saved by a request that raced this one. */
  public static boolean isDuplicate(DataIntegrityViolationException e) {
    return e.getCause() instanceof ConstraintViolationException violation
        && violation.getKind() == ConstraintKind.UNIQUE;
  }
}
