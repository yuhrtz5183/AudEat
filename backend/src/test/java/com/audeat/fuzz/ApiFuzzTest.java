package com.audeat.fuzz;

import static com.audeat.TestData.result;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.audeat.TestData;
import com.audeat.inspection.InspectionResult;
import com.audeat.remediation.RemediationTicket;
import com.audeat.remediation.RemediationTicketRepository;
import com.audeat.remediation.TicketStatus;
import com.audeat.store.Store;
import com.audeat.user.UserAccount;
import com.code_intelligence.jazzer.junit.FuzzTest;
import com.code_intelligence.jazzer.mutation.annotation.InRange;
import com.code_intelligence.jazzer.mutation.annotation.NotNull;
import com.code_intelligence.jazzer.mutation.annotation.WithUtf8Length;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Fuzzes the endpoints that store what a user typed. Each target sends generated input to the real
 * controller, service and database and checks that the API never fails with an unhandled exception,
 * never blames the wrong thing, and saves exactly what it accepted.
 *
 * <p>A normal test run only replays the saved inputs. See "Fuzz testing" in README.md to fuzz.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApiFuzzTest {

  private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0};
  private static final String[] DECISIONS = {"approved", "rejected", "follow_up"};

  @Autowired private MockMvc mvc;
  @Autowired private JsonMapper json;
  @Autowired private TestData testData;
  @Autowired private RemediationTicketRepository tickets;
  @Autowired private Clock clock;

  /** Hashing at production strength would limit the sign-up targets to a few inputs a second. */
  @TestConfiguration
  static class FastPasswords {
    @Bean
    @Primary
    PasswordEncoder fastPasswordEncoder() {
      return new BCryptPasswordEncoder(4);
    }
  }

  /** US 12, 16: an accepted account keeps its names and can sign in. */
  @FuzzTest(maxDuration = "5m")
  void register(
      @WithUtf8Length(max = 120) String firstName,
      @WithUtf8Length(max = 120) String lastName,
      @NotNull @WithUtf8Length(max = 80) String mailbox,
      @WithUtf8Length(max = 90) String password,
      boolean owner,
      @WithUtf8Length(max = 260) String storeName,
      @WithUtf8Length(max = 260) String storeAddress)
      throws Exception {
    testData.cleanAll();
    String email = mailbox + "@example.com";
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("firstName", firstName);
    body.put("lastName", lastName);
    body.put("email", email);
    body.put("password", password);
    body.put("role", owner ? "owner" : "inspector");
    body.put("storeName", storeName);
    body.put("storeAddress", storeAddress);

    MockHttpServletResponse response = send(null, post("/api/auth/register"), body);

    // There is no other account, so 409 "already registered" would be wrong.
    assertThat(response.getStatus()).isIn(201, 400);
    if (response.getStatus() == 201) {
      JsonNode user = read(response);
      assertThat(user.get("firstName").asString()).isEqualTo(firstName.trim());
      assertThat(user.get("lastName").asString()).isEqualTo(lastName.trim());
      Map<String, Object> login = Map.of("email", email, "password", password);
      assertThat(send(null, post("/api/auth/login"), login).getStatus()).isEqualTo(200);
    }
  }

  /** US 13: anyone can send anything to the sign-in endpoint. */
  @FuzzTest(maxDuration = "5m")
  void login(
      @WithUtf8Length(max = 120) String email, @WithUtf8Length(max = 120) String password)
      throws Exception {
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("email", email);
    body.put("password", password);

    assertThat(send(null, post("/api/auth/login"), body).getStatus()).isIn(400, 401);
  }

  /** US 3: a ticket for an issue that has none is created or gets a field error. */
  @FuzzTest(maxDuration = "5m")
  void createTicket(@WithUtf8Length(max = 1100) String requiredRemediation, LocalDate deadline)
      throws Exception {
    testData.cleanAll();
    UserAccount inspector = testData.inspector();
    InspectionResult issue = flaggedIssue(inspector);
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("requiredRemediation", requiredRemediation);
    body.put("deadline", deadline == null ? null : deadline.toString());

    MockHttpServletResponse response =
        send(inspector, post("/api/results/{id}/ticket", issue.getId()), body);

    // The issue has no ticket yet, so 409 "already has a ticket" would be wrong.
    assertThat(response.getStatus()).isIn(201, 400);
    if (response.getStatus() == 201) {
      JsonNode ticket = read(response);
      assertThat(ticket.get("requiredRemediation").asString())
          .isEqualTo(requiredRemediation.strip());
      assertThat(ticket.get("deadline").asString()).isEqualTo(deadline.toString());
      assertThat(ticket.get("overdue").asBoolean()).as("overdue when created").isFalse();
    }
  }

  /** US 6, 7: a review is saved or gets a field error. */
  @FuzzTest(maxDuration = "5m")
  void review(
      @InRange(min = 0, max = 2) int decision,
      @WithUtf8Length(max = 1100) String comment,
      LocalDate followUpDate)
      throws Exception {
    testData.cleanAll();
    UserAccount inspector = testData.inspector();
    RemediationTicket ticket = ticket(inspector, TicketStatus.AWAITING_REVIEW);
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("decision", DECISIONS[decision]);
    body.put("comment", comment);
    body.put("followUpDate", followUpDate == null ? null : followUpDate.toString());

    MockHttpServletResponse response =
        send(inspector, post("/api/tickets/{id}/review", ticket.getId()), body);

    assertThat(response.getStatus()).isIn(200, 400);
    TicketStatus saved = tickets.findById(ticket.getId()).orElseThrow().getStatus();
    assertThat(saved == TicketStatus.AWAITING_REVIEW).isEqualTo(response.getStatus() == 400);
  }

  /** US 2: the note on a checklist line of a draft inspection. */
  @FuzzTest(maxDuration = "5m")
  void updateResult(Boolean compliant, @WithUtf8Length(max = 1100) String comment)
      throws Exception {
    testData.cleanAll();
    UserAccount inspector = testData.inspector();
    Store store = testData.store("Blue Plate Diner");
    MockHttpServletResponse draft =
        send(inspector, post("/api/stores/{id}/inspections", store.getId()), Map.of());
    long resultId = read(draft).get("results").get(0).get("id").asLong();
    Map<String, Object> body = new LinkedHashMap<>();
    body.put("compliant", compliant);
    body.put("comment", comment);

    MockHttpServletResponse response = send(inspector, put("/api/results/{id}", resultId), body);

    assertThat(response.getStatus()).isIn(200, 400);
    if (response.getStatus() == 200 && comment != null && !comment.isBlank()) {
      assertThat(read(response).get("comment").asString()).isEqualTo(comment.strip());
    }
  }

  /** US 5: the owner's evidence, a comment and an uploaded file. */
  @FuzzTest(maxDuration = "5m")
  void submitEvidence(@WithUtf8Length(max = 1100) String comment, byte @NotNull [] tail)
      throws Exception {
    testData.cleanAll();
    UserAccount inspector = testData.inspector();
    UserAccount owner = testData.owner("Blue Plate Diner");
    RemediationTicket ticket = ticket(inspector, TicketStatus.OPEN);
    byte[] photo = new byte[PNG.length + tail.length];
    System.arraycopy(PNG, 0, photo, 0, PNG.length);
    System.arraycopy(tail, 0, photo, PNG.length, tail.length);
    var request =
        multipart("/api/my-store/tickets/{id}/submissions", ticket.getId())
            .file(new MockMultipartFile("files", "fix.png", "image/png", photo));
    if (comment != null) {
      request.param("comment", comment);
    }

    MockHttpServletResponse response = perform(owner, request);

    assertThat(response.getStatus()).isIn(201, 400);
    TicketStatus saved = tickets.findById(ticket.getId()).orElseThrow().getStatus();
    assertThat(saved)
        .isEqualTo(
            response.getStatus() == 201 ? TicketStatus.AWAITING_REVIEW : TicketStatus.OPEN);
  }

  private InspectionResult flaggedIssue(UserAccount inspector) {
    Store store = testData.store("Blue Plate Diner");
    return result(testData.submittedInspection(store, inspector, 4), 4);
  }

  private RemediationTicket ticket(UserAccount inspector, TicketStatus status) {
    return testData.ticket(
        flaggedIssue(inspector), status, LocalDate.now(clock).plusDays(7));
  }

  private MockHttpServletResponse send(
      UserAccount user, AbstractMockHttpServletRequestBuilder<?> request, Map<String, ?> body)
      throws Exception {
    request
        .contentType(MediaType.APPLICATION_JSON)
        .content(json.writeValueAsString(body).getBytes(StandardCharsets.UTF_8));
    return perform(user, request);
  }

  private MockHttpServletResponse perform(
      UserAccount user, AbstractMockHttpServletRequestBuilder<?> request) throws Exception {
    if (user != null) {
      request.header(HttpHeaders.AUTHORIZATION, testData.bearer(user));
    }
    return mvc.perform(request).andReturn().getResponse();
  }

  private JsonNode read(MockHttpServletResponse response) throws Exception {
    return json.readTree(response.getContentAsByteArray());
  }
}
