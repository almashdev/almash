# Hides the values in database errors: the deploy log is public (REQ-103). Used by mask_sql_errors (infra/lib/common.sh) on what
# psql writes to stderr. The kind of error stays (the message, and the names of tables, columns, constraints and types);
# every other quoted text, DETAIL, statement, email and phone number goes.

# a value with a line break goes on under its line, with no name in front: those lines are dropped until the next line of psql's own
# (the hold space holds "v" while they are)
/^(psql:.*|\[almash\].*|(ERROR|FATAL|PANIC|WARNING|NOTICE|INFO|LOG|DETAIL|HINT|QUERY|STATEMENT|CONTEXT|LOCATION):.*|LINE [0-9]+:.*|(PL\/pgSQL|SQL) (function|statement) .*|COPY .*| *\^ *)$/{
  x
  s/.*/v/
  x
  b known
}
x
/^v$/{
  x
  d
}
x
:known
s/^((psql:.*: )?(DETAIL|QUERY|STATEMENT|LINE [0-9]+): *).*/\1(value hidden: the public log never shows table data)/
s/(Failing row contains ).*/\1(value hidden)/
s/=\([^)]*(\)|$)/=(value hidden)/g
# names stay, every other text in double quotes goes
s/((^|[^A-Za-z])(relation|table|column|constraint|index|function|procedure|type|enum|role|schema|database|sequence|trigger|policy|view|extension|operator|language|parameter|cursor|savepoint|domain|near|rule|field|variable) )"([A-Za-z_][A-Za-z0-9_.$]*)"/\1\x01\4\x02/g
s/"[^"]*("|$)/"(value hidden)"/g
s/\x01/"/g
s/\x02/"/g
s/(^|[^A-Za-z0-9])'[^']*('|$)/\1'(value hidden)'/g
s/[^][ <>"'(),;:=]+@[^][ <>"'(),;:=]+\.[A-Za-z]{2,}/(email hidden)/g
s/(^|[^A-Za-z0-9-])\+[0-9][0-9 ().-]{6,}[0-9]/\1(number hidden)/g
s/(^|[^A-Za-z0-9-])(1[ .-]?)?\(?[0-9]{3}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4}($|[^A-Za-z0-9-])/\1(number hidden)\3/g
