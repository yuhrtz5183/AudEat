package com.audeat.common;

import static com.audeat.TestData.result;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.audeat.TestData;
import com.audeat.inspection.InspectionResult;
import com.audeat.remediation.RemediationTicket;
import com.audeat.remediation.RemediationTicketRepository;
import com.audeat.remediation.TicketStatus;
import com.audeat.user.UserAccount;
import com.audeat.user.UserAccountRepository;
import com.jayway.jsonpath.JsonPath;
import java.time.Clock;
import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;

/**
 * Input PostgreSQL cannot store, found by fuzzing ({@code com.audeat.fuzz}) and by reviewing the
 * fixes: a NUL character, half a surrogate pair, dates outside PostgreSQL's range, and an email that
 * grows when lower-cased. Each used to be a 500, a 409 that blamed something else, or changed text.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class UnstorableInputApiTest {

  private static final String MALFORMED = "Request body is missing or malformed.";
  private static final String TOO_FAR = "+999999999-12-31";
  private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0};

  /** The JSON escape for a NUL character. */
  private static final String NUL = "\\u0000";

  @Autowired private MockMvc mvc;
  @Autowired private TestData testData;
  @Autowired private UserAccountRepository users;
  @Autowired private RemediationTicketRepository tickets;
  @Autowired private Clock clock;

  private UserAccount inspector;
  private LocalDate nextWeek;

  @BeforeEach
  void cleanDatabase() {
    testData.cleanAll();
    inspector = testData.inspector();
    nextWeek = LocalDate.now(clock).plusDays(7);
  }

  @Test
  @DisplayName("sign-up: NUL in a name is malformed, not \"already registered\"")
  void registerWithNul() throws Exception {
    long before = users.count();
    String body =
        """
        {"firstName": "A%sda", "lastName": "Inspector", "email": "ada@example.com",
         "password": "correct-horse", "role": "inspector"}"""
            .formatted(NUL);

    json(null, post("/api/auth/register"), body)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.message").value(MALFORMED));
    assertThat(users.count()).isEqualTo(before);
  }

  @Test
  @DisplayName("sign-up: an email that is too long once lower-cased is a field error")
  void registerWithGrowingEmail() throws Exception {
    // U+0130 lower-cases to two characters: 142 characters as sent, 272 as stored.
    String body =
        """
        {"firstName": "Ada", "lastName": "Inspector", "email": "%s@example.com",
         "password": "correct-horse", "role": "inspector"}"""
            .formatted("\\u0130".repeat(130));

    json(null, post("/api/auth/register"), body)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.email").value("Use 254 characters or fewer."));
  }

  @Test
  @DisplayName("sign-in: NUL in the email is malformed, not a server error")
  void loginWithNul() throws Exception {
    String body = "{\"email\": \"ada%s@example.com\", \"password\": \"x\"}".formatted(NUL);

    json(null, post("/api/auth/login"), body)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.message").value(MALFORMED));
  }

  @Test
  @DisplayName("a checklist note with NUL is malformed, not a server error")
  void resultCommentWithNul() throws Exception {
    long storeId = testData.store("Blue Plate Diner").getId();
    String draft =
        json(inspector, post("/api/stores/{id}/inspections", storeId), "{}")
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    int resultId = JsonPath.read(draft, "$.results[0].id");

    json(
            inspector,
            put("/api/results/{id}", resultId),
            "{\"compliant\": false, \"comment\": \"Cooler%s\"}".formatted(NUL))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.message").value(MALFORMED));
  }

  @Test
  @DisplayName("a ticket with NUL is malformed, not \"already has a ticket\"")
  void ticketWithNul() throws Exception {
    String body =
        "{\"requiredRemediation\": \"Fix%s\", \"deadline\": \"%s\"}".formatted(NUL, nextWeek);

    json(inspector, post("/api/results/{id}/ticket", issue().getId()), body)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.message").value(MALFORMED));
    assertThat(tickets.count()).isZero();
  }

  @Test
  @DisplayName("half a surrogate pair is malformed, not saved as \"?\"")
  void ticketWithHalfSurrogate() throws Exception {
    String body =
        "{\"requiredRemediation\": \"Fix\\ud800it\", \"deadline\": \"%s\"}".formatted(nextWeek);

    json(inspector, post("/api/results/{id}/ticket", issue().getId()), body)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.message").value(MALFORMED));
    assertThat(tickets.count()).isZero();
  }

  @Test
  @DisplayName("a deadline before PostgreSQL's range is refused as past")
  void ticketDeadlineTooEarly() throws Exception {
    String body = "{\"requiredRemediation\": \"Fix it.\", \"deadline\": \"-999999999-01-01\"}";

    json(inspector, post("/api/results/{id}/ticket", issue().getId()), body)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.deadline").value("The deadline must be today or later."));
    assertThat(tickets.count()).isZero();
  }

  @Test
  @DisplayName("a deadline past PostgreSQL's range is a field error, not \"already has a ticket\"")
  void ticketDeadlineTooFar() throws Exception {
    String body =
        "{\"requiredRemediation\": \"Fix it.\", \"deadline\": \"%s\"}".formatted(TOO_FAR);

    json(inspector, post("/api/results/{id}/ticket", issue().getId()), body)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.deadline").value("Enter a valid date."));
    assertThat(tickets.count()).isZero();
  }

  @Test
  @DisplayName("a review comment with NUL is malformed, and the evidence still waits")
  void reviewWithNul() throws Exception {
    RemediationTicket ticket = ticket(TicketStatus.AWAITING_REVIEW);

    json(
            inspector,
            post("/api/tickets/{id}/review", ticket.getId()),
            "{\"decision\": \"rejected\", \"comment\": \"No%s\"}".formatted(NUL))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.message").value(MALFORMED));
    assertStatus(ticket, TicketStatus.AWAITING_REVIEW);
  }

  @Test
  @DisplayName("a follow-up past PostgreSQL's range is a field error, and the evidence still waits")
  void followUpTooFar() throws Exception {
    RemediationTicket ticket = ticket(TicketStatus.AWAITING_REVIEW);

    json(
            inspector,
            post("/api/tickets/{id}/review", ticket.getId()),
            "{\"decision\": \"follow_up\", \"followUpDate\": \"%s\"}".formatted(TOO_FAR))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.followUpDate").value("Enter a valid date."));
    assertStatus(ticket, TicketStatus.AWAITING_REVIEW);
  }

  @Test
  @DisplayName("an evidence comment with NUL is a field error, and the ticket stays open")
  void evidenceWithNul() throws Exception {
    RemediationTicket ticket = ticket(TicketStatus.OPEN);
    UserAccount owner = testData.owner("Blue Plate Diner");

    perform(
            owner,
            multipart("/api/my-store/tickets/{id}/submissions", ticket.getId())
                .file(new MockMultipartFile("files", "fix.png", "image/png", PNG))
                .param("comment", "Fixed\0it."))
        .andExpect(status().isBadRequest())
        .andExpect(
            jsonPath("$.errors.comment").value("Remove the characters that cannot be saved."));
    assertStatus(ticket, TicketStatus.OPEN);
  }

  private InspectionResult issue() {
    return result(
        testData.submittedInspection(testData.store("Blue Plate Diner"), inspector, 4), 4);
  }

  private RemediationTicket ticket(TicketStatus status) {
    return testData.ticket(issue(), status, nextWeek);
  }

  private void assertStatus(RemediationTicket ticket, TicketStatus expected) {
    assertThat(tickets.findById(ticket.getId()).orElseThrow().getStatus()).isEqualTo(expected);
  }

  private ResultActions json(
      UserAccount user, AbstractMockHttpServletRequestBuilder<?> request, String body)
      throws Exception {
    return perform(user, request.contentType(MediaType.APPLICATION_JSON).content(body));
  }

  private ResultActions perform(UserAccount user, AbstractMockHttpServletRequestBuilder<?> request)
      throws Exception {
    if (user != null) {
      request.header(HttpHeaders.AUTHORIZATION, testData.bearer(user));
    }
    return mvc.perform(request);
  }
}
