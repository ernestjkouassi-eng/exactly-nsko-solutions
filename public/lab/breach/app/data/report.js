// Example run on our practice app, simulated. Built by tools/build_report.py from our own verifier run.
window.BREACH_REPORT = {
 "label": "Example run on our practice app, simulated",
 "target": "Practice shop (ours)",
 "scope": "Sealed lab network with no internet. Fake shop, fake customers, fake orders.",
 "classes": [
  "Injection",
  "Cross-site scripting",
  "Sign in",
  "Authorisation",
  "Server requests"
 ],
 "phases": [
  "Read the code",
  "Map the app",
  "Prove each hole",
  "Write the report"
 ],
 "findings": [
  {
   "id": "INJ-VULN-01",
   "cls": "Injection",
   "sev": "Critical",
   "title": "Product search can be turned into a database command",
   "where": "GET /api/products",
   "what": "The search box text is pasted straight into the database query.",
   "why": "Anyone could read data they should never see, such as hidden products, and in a real shop customer records.",
   "fix": "Pass the search text to the database as a value, never as part of the command. Show a plain error, not the database message.",
   "file": "practice-app/weak/app.py",
   "line": 88,
   "before": [
    "sql = \"SELECT id, name, price_pence FROM products WHERE hidden = 0 AND name LIKE '%\" + term + \"%'\"",
    "try:",
    "    rows = DB.execute(sql).fetchall()",
    "except sqlite3.Error as e:",
    "    return self.send(500, {\"error\": str(e)})"
   ],
   "after": [
    "sql = \"SELECT id, name, price_pence FROM products WHERE hidden = 0 AND name LIKE ?\"",
    "try:",
    "    rows = DB.execute(sql, (\"%\" + term + \"%\",)).fetchall()",
    "except sqlite3.Error:",
    "    return self.send(500, {\"error\": \"Search failed\"})"
   ],
   "proven": true,
   "evidence": "A search that matches nothing returned 6 products, including hidden ones",
   "rechecked_closed": true,
   "recheck": "Search text is treated as text: hidden products stay hidden"
  },
  {
   "id": "AUTHZ-VULN-01",
   "cls": "Authorisation",
   "sev": "High",
   "title": "Customers can open other customers' orders",
   "where": "GET /api/orders/{id}",
   "what": "The order page checks you are signed in, but not that the order is yours.",
   "why": "Any customer could read every other customer's order and home address by changing the number.",
   "fix": "Only return an order when it belongs to the signed-in customer.",
   "file": "practice-app/weak/app.py",
   "line": 102,
   "before": [
    "row = DB.execute(\"SELECT id, customer_id, item, address FROM orders WHERE id = ?\", (int(m.group(1)),)).fetchone()"
   ],
   "after": [
    "row = DB.execute(\"SELECT id, customer_id, item, address FROM orders WHERE id = ? AND customer_id = ?\", (int(m.group(1)), me)).fetchone()"
   ],
   "proven": true,
   "evidence": "Signed in as one fake customer, another fake customer's order and address came back",
   "rechecked_closed": true,
   "recheck": "Another customer's order is refused (404)"
  },
  {
   "id": "AUTH-VULN-01",
   "cls": "Sign in",
   "sev": "High",
   "title": "Passwords can be guessed without limit",
   "where": "POST /api/login",
   "what": "The sign in page never slows down repeated wrong passwords, and tells you which emails have accounts.",
   "why": "An attacker could find real accounts and keep guessing their passwords.",
   "fix": "Allow five tries per 15 minutes and give the same reply for every failed sign in.",
   "file": "practice-app/weak/app.py",
   "line": 136,
   "before": [
    "row = DB.execute(\"SELECT id, password FROM customers WHERE email = ?\", (email,)).fetchone()",
    "if not row:",
    "    return self.send(401, {\"error\": \"No account with that email\"})",
    "if row[1] != password:",
    "    return self.send(401, {\"error\": \"Wrong password\"})"
   ],
   "after": [
    "key = email.lower() + \"|\" + self.client_address[0]",
    "recent = [t for t in ATTEMPTS.get(key, []) if time.time() - t < 900]",
    "if len(recent) >= 5:",
    "    return self.send(429, {\"error\": \"Too many tries. Wait 15 minutes.\"})",
    "row = DB.execute(\"SELECT id, password FROM customers WHERE email = ?\", (email,)).fetchone()",
    "if not row or not hmac.compare_digest(row[1].encode(), password.encode()):",
    "    ATTEMPTS[key] = recent + [time.time()]",
    "    return self.send(401, {\"error\": \"Email or password is wrong\"})",
    "ATTEMPTS.pop(key, None)"
   ],
   "proven": true,
   "evidence": "Replies reveal which emails have accounts. Eight wrong passwords in a row were never slowed or blocked",
   "rechecked_closed": true,
   "recheck": "Repeated wrong passwords are blocked after five"
  },
  {
   "id": "SSRF-VULN-01",
   "cls": "Server requests",
   "sev": "High",
   "title": "Image import can reach private services",
   "where": "POST /api/import-image",
   "what": "The server fetches any web address it is given, including its own private pages.",
   "why": "An attacker could use the shop to reach systems that should only be visible inside the company.",
   "fix": "Only fetch images from the approved image host, and never from private or local addresses.",
   "file": "practice-app/weak/app.py",
   "line": 155,
   "before": [
    "try:",
    "    with urllib.request.urlopen(url, timeout=3) as r:",
    "        data = r.read(2048)",
    "except Exception as e:  # noqa: BLE001",
    "    return self.send(400, {\"error\": \"Could not fetch: \" + type(e).__name__})"
   ],
   "after": [
    "p = urlparse(url)",
    "if p.scheme != \"https\" or p.hostname not in IMAGE_HOSTS:",
    "    return self.send(400, {\"error\": \"Images can only come from the approved image host\"})",
    "try:",
    "    host_ip = ipaddress.ip_address(__import__(\"socket\").gethostbyname(p.hostname))",
    "    if host_ip.is_private or host_ip.is_loopback or host_ip.is_link_local:",
    "        return self.send(400, {\"error\": \"Address not allowed\"})",
    "    with urllib.request.urlopen(url, timeout=3) as r:",
    "        data = r.read(2048)",
    "except Exception as e:  # noqa: BLE001",
    "    return self.send(400, {\"error\": \"Could not fetch: \" + type(e).__name__})"
   ],
   "proven": true,
   "evidence": "The image import fetched the shop's private internal page for us",
   "rechecked_closed": true,
   "recheck": "The image import refuses anything but the approved image host"
  },
  {
   "id": "XSS-VULN-01",
   "cls": "Cross-site scripting",
   "sev": "Medium",
   "title": "Reviews can carry code into the page",
   "where": "GET /product/{id}",
   "what": "Review text is written into the product page exactly as typed.",
   "why": "A review could run code in other shoppers' browsers, for example to take over their session.",
   "fix": "Escape review text so it always shows as words, never as page code.",
   "file": "practice-app/weak/app.py",
   "line": 116,
   "before": [
    "items = \"\".join(\"<li>\" + r[0] + \"</li>\" for r in revs)"
   ],
   "after": [
    "items = \"\".join(\"<li>\" + html.escape(r[0]) + \"</li>\" for r in revs)"
   ],
   "proven": true,
   "evidence": "Text typed into a review is served back as page code",
   "rechecked_closed": true,
   "recheck": "Review text is shown as text, not page code"
  }
 ]
}
