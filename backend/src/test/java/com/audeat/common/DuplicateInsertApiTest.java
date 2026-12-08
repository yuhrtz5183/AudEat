package com.audeat.common;

import static com.audeat.TestData.result;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doReturn;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.audeat.TestData;
import com.audeat.inspection.InspectionResult;
import com.audeat.remediation.RemediationTicketRepository;
import com.audeat.user.UserAccount;
import com.audeat.user.UserAccountRepository;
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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Two requests that race past the "already exists" check: the second insert breaks the unique
 * constraint and must still get the 409, now that other database errors no longer do.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DuplicateInsertApiTest {

  @Autowired private MockMvc mvc;
  @Autowired private TestData testData;
  @Autowired private Clock clock;
  @MockitoSpyBean private UserAccountRepository users;
  @MockitoSpyBean private RemediationTicketRepository tickets;

  @BeforeEach
  void cleanDatabase() {
    testData.cleanAll();
  }

  @Test
  @DisplayName("AC 12.2: a duplicate email caught by the database is still \"already registered\"")
  void emailRace() throws Exception {
    doReturn(false).when(users).existsByEmail(any());
    String body =
        """
        {"firstName": "Ada", "lastName": "Inspector", "email": "ada@example.com",
         "password": "correct-horse", "role": "inspector"}""";
    var request = post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(body);

    mvc.perform(request).andExpect(status().isCreated());
    mvc.perform(request)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.message").value("This email is already registered."));
  }

  @Test
  @DisplayName("a duplicate ticket caught by the database is still \"already has a ticket\"")
  void ticketRace() throws Exception {
    doReturn(false).when(tickets).existsByResultId(anyLong());
    UserAccount inspector = testData.inspector();
    InspectionResult issue =
        result(testData.submittedInspection(testData.store("Blue Plate Diner"), inspector, 4), 4);
    var request =
        post("/api/results/{id}/ticket", issue.getId())
            .header(HttpHeaders.AUTHORIZATION, testData.bearer(inspector))
            .contentType(MediaType.APPLICATION_JSON)
            .content(
                "{\"requiredRemediation\": \"Fix it.\", \"deadline\": \"%s\"}"
                    .formatted(LocalDate.now(clock).plusDays(7)));

    mvc.perform(request).andExpect(status().isCreated());
    mvc.perform(request)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.message").value("This issue already has a remediation ticket."));
  }
}
