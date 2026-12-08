package com.audeat.common;

import java.time.LocalDate;

/** Limits on input that PostgreSQL cannot store as sent, checked before it reaches the database. */
public final class InputRules {

  /** The last date with a four-digit year. PostgreSQL refuses dates far beyond it. */
  public static final LocalDate LAST_DATE = LocalDate.of(9999, 12, 31);

  private InputRules() {}

  /**
   * Whether the text holds a character PostgreSQL cannot keep: NUL (U+0000), which it refuses, or
   * half of a surrogate pair, which is not a character and would be saved as "?".
   */
  public static boolean hasUnstorableCharacter(String text) {
    return text != null
        && text.codePoints()
            .anyMatch(code -> code == 0 || (code >= 0xD800 && code <= 0xDFFF));
  }
}
