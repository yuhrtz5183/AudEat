package com.audeat.fuzz;

import static org.assertj.core.api.Assertions.assertThat;

import com.audeat.photo.ImageFiles;
import com.code_intelligence.jazzer.junit.FuzzTest;
import com.code_intelligence.jazzer.mutation.annotation.NotNull;
import com.code_intelligence.jazzer.mutation.annotation.WithLength;
import java.util.Arrays;
import java.util.Optional;
import java.util.Set;

/**
 * Fuzzes the photo type check, which reads whatever bytes a user uploads (AC 2.2, 5.1).
 */
class ImageFilesFuzzTest {

  private static final Set<String> STORED_TYPES = Set.of("image/jpeg", "image/png", "image/webp");

  /** The longest signature: RIFF, a 4-byte size, then WEBP. */
  private static final int SIGNATURE_LENGTH = 12;

  @FuzzTest(maxDuration = "1m")
  void contentType(byte @NotNull @WithLength(max = 64) [] data) {
    byte[] before = data.clone();

    Optional<String> type = ImageFiles.contentType(data);

    // Only types the photos table accepts, decided by the signature alone.
    type.ifPresent(value -> assertThat(STORED_TYPES).contains(value));
    byte[] signature = Arrays.copyOf(data, Math.min(data.length, SIGNATURE_LENGTH));
    assertThat(ImageFiles.contentType(signature)).isEqualTo(type);
    assertThat(data).isEqualTo(before);
  }
}
