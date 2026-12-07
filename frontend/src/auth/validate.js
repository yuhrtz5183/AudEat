const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateAuth(mode, values) {
  const errors = {}

  if (mode === 'signup') {
    const firstName = values.firstName.trim()
    const lastName = values.lastName.trim()
    if (!firstName) {
      errors.firstName = 'Enter your first name.'
    } else if (firstName.length > 50) {
      errors.firstName = 'Use 50 characters or fewer.'
    }
    if (!lastName) {
      errors.lastName = 'Enter your last name.'
    } else if (lastName.length > 50) {
      errors.lastName = 'Use 50 characters or fewer.'
    }
  }

  if (!values.email.trim()) {
    errors.email = 'Enter your email.'
  } else if (!EMAIL.test(values.email.trim())) {
    errors.email = 'Enter a valid email address.'
  }

  if (!values.password) {
    errors.password = 'Enter your password.'
  } else if (mode === 'signup' && values.password.length < 8) {
    errors.password = 'Use at least 8 characters.'
  }

  if (mode === 'signup') {
    if (!values.role) {
      errors.role = 'Choose inspector or store owner.'
    }
    if (values.role === 'owner') {
      const storeName = values.storeName.trim()
      const storeAddress = values.storeAddress.trim()
      if (!storeName) {
        errors.storeName = "Enter your store's name."
      } else if (storeName.length > 120) {
        errors.storeName = 'Use 120 characters or fewer.'
      }
      if (!storeAddress) {
        errors.storeAddress = "Enter your store's address."
      } else if (storeAddress.length > 200) {
        errors.storeAddress = 'Use 200 characters or fewer.'
      }
    }
    if (!values.confirm) {
      errors.confirm = 'Confirm your password.'
    } else if (values.confirm !== values.password) {
      errors.confirm = 'Passwords do not match.'
    }
  }

  return errors
}

export function focusFirstError(errors) {
  const id = errors.firstName
    ? 'firstName'
    : errors.lastName
      ? 'lastName'
      : errors.email
      ? 'email'
      : errors.role
        ? 'role-inspector'
        : errors.storeName
          ? 'storeName'
          : errors.storeAddress
            ? 'storeAddress'
            : errors.password
              ? 'password'
              : errors.confirm
                ? 'confirm'
                : null

  if (id) document.getElementById(id)?.focus()
}
