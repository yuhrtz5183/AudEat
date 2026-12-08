package com.audeat.common;

import java.time.LocalDate;

/** Limits on input that PostgreSQL cannot store, checked before it reaches the database. */
public final class InputRules {

  /** The last date with a four-digit year. PostgreSQL refuses dates far beyond it. */
  public static final LocalDate LAST_DATE = LocalDate.of(9999, 12, 31);

  private InputRules() {}

  /** Whether the text holds a NUL character (U+0000), which a PostgreSQL text column refuses. */
  public static boolean hasNul(String text) {
    return text != null && text.indexOf('\0') >= 0;
  }
}
