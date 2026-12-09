// Supplemental Gherkin descriptions for non-UI suites listed in the local Run Tests workspace
// (Accessibility baseline checks and API contract suites). UI scenarios come from gherkin-templates.ts.
export const SUPPLEMENTAL_GHERKIN: Readonly<Record<string, readonly [feature: string, ...steps: string[]]>> = {
  A11Y001: [
    'Accessibility baseline',
    'Given a shopper has opened the home page',
    'When the page is checked for WCAG 2.1 A and AA findings',
    'Then no new accessibility findings are introduced beyond the home-page baseline'
  ],
  A11Y002: [
    'Accessibility baseline',
    'Given a shopper searches the product catalog for Blue Top',
    'When the matching results are checked for WCAG 2.1 A and AA findings',
    'Then no new accessibility findings are introduced beyond the product-listing baseline'
  ],
  A11Y003: [
    'Accessibility baseline',
    'Given a shopper has opened the Blue Top product detail page',
    'When the product detail page is scanned for WCAG 2.1 A and AA findings',
    'Then no new accessibility findings are introduced beyond the product-detail baseline'
  ],
  A11Y004: [
    'Accessibility baseline',
    'Given a shopper has added Blue Top to the cart',
    'When the cart containing that product is checked for WCAG 2.1 A and AA findings',
    'Then no new accessibility findings are introduced beyond the cart baseline'
  ],
  A11Y005: [
    'Accessibility baseline',
    'Given a signed-in customer has Blue Top in the cart',
    'When the address and order review sections are displayed at checkout and scanned',
    'Then no new accessibility findings are introduced beyond the checkout baseline'
  ],
  A11Y006: [
    'Accessibility baseline',
    'Given the Search button is visible on the product listing page',
    'When the fill and border contrast are measured against the surrounding background',
    'Then contrast below 3:1 on both boundaries is recorded as a finding',
    'And the finding is compared with the Search button baseline'
  ],
  A11Y007: [
    'Accessibility baseline',
    'Given a guest opens the checkout dialog with a product in the cart',
    'When keyboard focus entry, Escape dismissal, and focus return to Proceed To Checkout are checked',
    'Then any focus or dismissal findings are compared with the guest dialog baseline'
  ],
  API001: [
    'Catalog API',
    'Given the product catalog is available',
    'When the client requests the product list',
    'Then the response body reports code 200 with a non-empty list and unique product IDs'
  ],
  API002: [
    'Catalog API',
    'Given the brand catalog is available',
    'When the client requests the brand list',
    'Then the response body reports code 200 with non-empty brand names'
  ],
  API003: [
    'Product search API',
    'Given the catalog contains products or categories matching top',
    'When the client searches for top',
    'Then the response body reports code 200 with at least one result',
    'And every result matches the term by product name or category name'
  ],
  API004: [
    'Product search API',
    'Given no search term is provided',
    'When the client submits a product search',
    'Then the response body reports code 400 and says the search_product parameter is missing'
  ],
  API005: [
    'Product search API',
    'Given a unique search term that matches no product or category',
    'When the client submits the search',
    'Then the response body reports code 200 with an empty product list'
  ],
  API006: [
    'Login check API',
    'Given a password is supplied without an email',
    'When the client requests login verification',
    'Then the response body reports code 400 and says an email or password parameter is missing'
  ],
  API007: [
    'Login check API',
    'Given an email address that has never been registered',
    'When the client requests login verification with that email',
    'Then the response body reports code 404 and says the user was not found'
  ],
  API008: [
    'Unsupported API methods',
    'Given the product list endpoint accepts catalog reads',
    'When the client sends POST to /api/productsList',
    'Then the response body reports code 405 and says the method is unsupported'
  ],
  API009: [
    'Unsupported API methods',
    'Given the brand list endpoint accepts catalog reads',
    'When the client sends PUT to /api/brandsList',
    'Then the response body reports code 405 and says the method is unsupported'
  ],
  API010: [
    'Unsupported API methods',
    'Given the login verification endpoint',
    'When the client sends DELETE to /api/verifyLogin',
    'Then the response body reports code 405 and says the method is unsupported'
  ],
  API011: [
    'Account lookup API',
    'Given no email address is supplied',
    'When the client requests an account lookup',
    'Then the response body reports code 400 and says the email parameter is missing'
  ],
  API012: [
    'Account lookup API',
    'Given an email address that cannot be registered in this suite',
    'When the client requests an account lookup',
    'Then the response body reports code 404 and says the account was not found'
  ],
  API013: [
    'Catalog API',
    'Given the browser tests rely on a set of known product records',
    'When the client retrieves the live product catalog',
    'Then the response body reports code 200',
    'And the expected product IDs, names, and prices match the live records'
  ],
  API101: [
    'Generated account lifecycle API',
    'Given a new generated customer account',
    'When the account is created, looked up, verified, updated, and deleted',
    'Then the API confirms each successful operation',
    'And the update changes the requested fields while keeping the account ID and email',
    'And lookup and login verification both report the account is absent after deletion'
  ],
  API102: [
    'Generated account lifecycle API',
    'Given a generated customer account already exists',
    'When the client attempts to register the same email again',
    'Then the response body reports code 400 and says the email already exists',
    'And a second lookup confirms the original account is unchanged'
  ],
  API103: [
    'Generated account lifecycle API',
    'Given a generated customer account exists',
    'When the client tries to delete it with the wrong password',
    'Then the response body reports code 404 and refuses the deletion',
    'And a lookup confirms the same account is still present'
  ],
  API104: [
    'Generated account lifecycle API',
    'Given a generated customer account exists',
    'When the client tries to update its company and city with the wrong password',
    'Then the response body reports code 404 and refuses the update',
    'And a lookup confirms neither field changed'
  ]
};
