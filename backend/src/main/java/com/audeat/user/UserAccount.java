package com.audeat.user;

import com.audeat.store.Store;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;

/** A registered inspector or store owner. */
@Entity
@Table(name = "users")
public class UserAccount {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "first_name", nullable = false, length = 50)
  private String firstName;

  @Column(name = "last_name", nullable = false, length = 50)
  private String lastName;

  @Column(nullable = false, unique = true)
  private String email;

  @Column(name = "password_hash", nullable = false)
  private String passwordHash;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private Role role;

  /** The owner's store; null for inspectors. */
  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "store_id")
  private Store store;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  protected UserAccount() {}

  public UserAccount(
      String firstName,
      String lastName,
      String email,
      String passwordHash,
      Role role,
      Store store,
      Instant createdAt) {
    this.firstName = firstName;
    this.lastName = lastName;
    this.email = email;
    this.passwordHash = passwordHash;
    this.role = role;
    this.store = store;
    this.createdAt = createdAt;
  }

  /** A demo or test account still named as "First Last". A single word is the first name. */
  public static UserAccount of(
      String fullName, String email, String passwordHash, Role role, Store store, Instant createdAt) {
    String trimmed = fullName.trim();
    int space = trimmed.indexOf(' ');
    String firstName = space < 0 ? trimmed : trimmed.substring(0, space);
    String lastName = space < 0 ? "" : trimmed.substring(space + 1).trim();
    return new UserAccount(firstName, lastName, email, passwordHash, role, store, createdAt);
  }

  public Long getId() {
    return id;
  }

  public String getFirstName() {
    return firstName;
  }

  public String getLastName() {
    return lastName;
  }

  /** The name shown on inspections and the signed-in header. */
  public String getName() {
    if (lastName == null || lastName.isBlank()) {
      return firstName;
    }
    return firstName + " " + lastName;
  }

  public String getEmail() {
    return email;
  }

  public String getPasswordHash() {
    return passwordHash;
  }

  public Role getRole() {
    return role;
  }

  public Store getStore() {
    return store;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }
}
