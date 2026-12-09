package com.audeat.fuzz;

import static org.assertj.core.api.Assertions.assertThat;

import com.audeat.photo.ImageFiles;
import com.code_intelligence.jazzer.junit.FuzzTest;
import com.code_intelligence.jazzer.mutation.annotation.NotNull;
import com.code_intelligence.jazzer.mutation.annotation.WithLength;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Map;
import java.util.Optional;

/**
 * Fuzzes the photo type check, which reads whatever bytes a user uploads (AC 2.2, 5.1).
 */
class ImageFilesFuzzTest {

  /** Each stored type and the shortest file that starts with its signature. */
  private static final Map<String, byte[]> SIGNATURES =
      Map.of(
          "image/jpeg", new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF},
          "image/png", new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A},
          "image/webp", "RIFF\0\0\0\0WEBP".getBytes(StandardCharsets.US_ASCII));

  /** The longest signature: RIFF, a 4-byte size, then WEBP. */
  private static final int SIGNATURE_LENGTH = 12;

  @FuzzTest(maxDuration = "1m")
  void contentType(byte @NotNull @WithLength(max = 64) [] data) {
    byte[] before = data.clone();

    Optional<String> type = ImageFiles.contentType(data);

    // Only types the photos table accepts, decided by the signature alone.
    type.ifPresent(value -> assertThat(SIGNATURES).containsKey(value));
    byte[] signature = Arrays.copyOf(data, Math.min(data.length, SIGNATURE_LENGTH));
    assertThat(ImageFiles.contentType(signature)).isEqualTo(type);
    assertThat(data).isEqualTo(before);

    // A real signature is accepted whatever bytes follow it.
    SIGNATURES.forEach(
        (expected, start) -> {
          byte[] file = Arrays.copyOf(start, start.length + data.length);
          System.arraycopy(data, 0, file, start.length, data.length);
          assertThat(ImageFiles.contentType(file)).hasValue(expected);
        });
  }
}
