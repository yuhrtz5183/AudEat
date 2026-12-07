package com.audeat.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.audeat.inspection.InspectionRepository;
import com.audeat.store.Store;
import com.audeat.store.StoreRepository;
import com.audeat.user.Role;
import com.audeat.user.UserAccount;
import com.audeat.user.UserAccountRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** US 12 Create an Account: {@code POST /api/auth/register}. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RegistrationApiTest {

  @Autowired private MockMvc mvc;
  @Autowired private UserAccountRepository users;
  @Autowired private StoreRepository stores;
  @Autowired private InspectionRepository inspections;
  @Autowired private PasswordEncoder passwordEncoder;

  @BeforeEach
  void clearUsers() {
    inspections.deleteAllInBatch();
    users.deleteAll();
  }

  @AfterEach
  void removeStoresCreatedByRegistration() {
    inspections.deleteAllInBatch();
    users.deleteAll();
    stores.deleteAll(stores.findAll().stream().filter(store -> store.getId() > 3).toList());
  }

  @Test
  @DisplayName("AC 12.1: registers an inspector with the selected role and a hashed password")
  void registersInspector() throws Exception {
    register(
            """
            {"firstName": " Ada ", "lastName": " Inspector ", "email": "Ada@Example.com",
             "password": "correct-horse", "role": "inspector"}
            """)
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.id").isNumber())
        .andExpect(jsonPath("$.firstName").value("Ada"))
        .andExpect(jsonPath("$.lastName").value("Inspector"))
        .andExpect(jsonPath("$.name").value("Ada Inspector"))
        .andExpect(jsonPath("$.email").value("ada@example.com"))
        .andExpect(jsonPath("$.role").value("inspector"))
        .andExpect(jsonPath("$.storeId").value(nullValue()))
        .andExpect(jsonPath("$.password").doesNotExist())
        .andExpect(jsonPath("$.passwordHash").doesNotExist());

    UserAccount saved = users.findByEmail("ada@example.com").orElseThrow();
    assertThat(saved.getFirstName()).isEqualTo("Ada");
    assertThat(saved.getLastName()).isEqualTo("Inspector");
    assertThat(saved.getRole()).isEqualTo(Role.INSPECTOR);
    assertThat(saved.getPasswordHash()).isNotEqualTo("correct-horse");
    assertThat(passwordEncoder.matches("correct-horse", saved.getPasswordHash())).isTrue();
  }

  @Test
  @DisplayName("AC 12.1: registers a store owner and creates the store they named")
  void registersOwnerWithNewStore() throws Exception {
    long before = stores.count();

    register(
            """
            {"firstName": "Sam", "lastName": "Owner", "email": "sam@example.com",
             "password": "tasty-noodles", "role": "owner", "storeName": " River Noodle Bar ",
             "storeAddress": " 12 River Rd "}
            """)
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.role").value("owner"))
        .andExpect(jsonPath("$.storeId").isNumber())
        .andExpect(jsonPath("$.storeName").value("River Noodle Bar"));

    UserAccount saved = users.findByEmail("sam@example.com").orElseThrow();
    Store created =
        stores.findAll().stream()
            .filter(store -> store.getName().equals("River Noodle Bar"))
            .findFirst()
            .orElseThrow();
    assertThat(saved.getRole()).isEqualTo(Role.OWNER);
    assertThat(created.getAddress()).isEqualTo("12 River Rd");
    assertThat(created.getId()).isGreaterThan(3);
    assertThat(stores.count()).isEqualTo(before + 1);
  }

  @Test
  @DisplayName("AC 12.1: an inspector is never tied to a store")
  void ignoresStoreForInspector() throws Exception {
    long before = stores.count();

    register(
            inspector("ada@example.com")
                .replace(
                    "\"role\": \"inspector\"",
                    "\"role\": \"inspector\", \"storeName\": \"Not a store\", \"storeAddress\": \"1 Nowhere\""))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.storeId").value(nullValue()));

    assertThat(stores.count()).isEqualTo(before);
  }

  @Test
  @DisplayName("AC 12.2: rejects an email that is already registered, ignoring case")
  void rejectsDuplicateEmail() throws Exception {
    register(inspector("ada@example.com")).andExpect(status().isCreated());

    register(inspector("ADA@EXAMPLE.COM"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.message").value("This email is already registered."));

    assertThat(users.count()).isEqualTo(1);
  }

  @Test
  @DisplayName("AC 12.3: reports every missing field and creates nothing")
  void rejectsMissingFields() throws Exception {
    register("{}")
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.firstName").value("Enter your first name."))
        .andExpect(jsonPath("$.errors.lastName").value("Enter your last name."))
        .andExpect(jsonPath("$.errors.email").value("Enter your email."))
        .andExpect(jsonPath("$.errors.password").value("Enter your password."))
        .andExpect(jsonPath("$.errors.role").value("Choose inspector or store owner."));

    assertThat(users.count()).isZero();
  }

  @Test
  @DisplayName("AC 12.3: a blank email reports the missing value, not the format")
  void blankEmailReportsMissing() throws Exception {
    register(inspector(""))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.email").value("Enter your email."));
  }

  @Test
  @DisplayName("AC 12.3: rejects a bad email, a short password and an unknown role")
  void rejectsInvalidValues() throws Exception {
    register(
            """
            {"firstName": "Ada", "lastName": "Inspector", "email": "ada@example", "password": "seven77", "role": "admin"}
            """)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.email").value("Enter a valid email address."))
        .andExpect(jsonPath("$.errors.password").value("Use at least 8 characters."))
        .andExpect(jsonPath("$.errors.role").value("Choose inspector or store owner."));

    assertThat(users.count()).isZero();
  }

  @Test
  @DisplayName("AC 12.3: accepts a password of exactly 8 characters")
  void acceptsEightCharacterPassword() throws Exception {
    register(inspector("ada@example.com").replace("correct-horse", "eight888"))
        .andExpect(status().isCreated());
  }

  @Test
  @DisplayName("AC 12.3: requires a store owner to name their store and its address")
  void requiresStoreForOwner() throws Exception {
    long before = stores.count();
    String owner =
        """
        {"firstName": "Sam", "lastName": "Owner", "email": "sam@example.com", "password": "tasty-noodles",
         "role": "owner", "storeName": %s, "storeAddress": %s}
        """;

    register(owner.formatted("null", "null"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.storeName").value("Enter your store's name."))
        .andExpect(jsonPath("$.errors.storeAddress").value("Enter your store's address."));
    register(owner.formatted("\"  \"", "\"12 River Rd\""))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.storeName").value("Enter your store's name."));
    register(owner.formatted("\"" + "n".repeat(121) + "\"", "\"" + "a".repeat(201) + "\""))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.storeName").value("Use 120 characters or fewer."))
        .andExpect(jsonPath("$.errors.storeAddress").value("Use 200 characters or fewer."));

    assertThat(users.count()).isZero();
    assertThat(stores.count()).isEqualTo(before);
  }

  @Test
  @DisplayName("rejects a password longer than BCrypt can hash")
  void rejectsOverlongPassword() throws Exception {
    register(inspector("ada@example.com").replace("correct-horse", "é".repeat(40)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors.password").value("Use a shorter password."));
  }

  @Test
  @DisplayName("rejects a malformed request body")
  void rejectsMalformedJson() throws Exception {
    register("{\"name\": ")
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.message").value("Request body is missing or malformed."));
  }

  private ResultActions register(String json) throws Exception {
    return mvc.perform(
        post("/api/auth/register").contentType(MediaType.APPLICATION_JSON).content(json));
  }

  private static String inspector(String email) {
    return """
        {"firstName": "Ada", "lastName": "Inspector", "email": "%s", "password": "correct-horse",
         "role": "inspector"}
        """
        .formatted(email);
  }
}
