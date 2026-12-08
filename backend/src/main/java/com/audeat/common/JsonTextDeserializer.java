package com.audeat.common;

import org.springframework.boot.jackson.JacksonComponent;
import tools.jackson.core.JacksonException;
import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.deser.jdk.StringDeserializer;

/**
 * Reads every JSON string in a request body. One with a character PostgreSQL cannot keep makes the
 * body malformed (400 from {@link ApiExceptionHandler}). No keyboard types these characters.
 */
@JacksonComponent
public class JsonTextDeserializer extends StringDeserializer {

  @Override
  public String deserialize(JsonParser parser, DeserializationContext context)
      throws JacksonException {
    String text = super.deserialize(parser, context);
    if (InputRules.hasUnstorableCharacter(text)) {
      throw context.weirdStringException(text, String.class, "contains a character that cannot be stored");
    }
    return text;
  }
}
