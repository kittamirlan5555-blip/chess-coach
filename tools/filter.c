// Быстрый фильтр PGN Lichess: оставляет партии с оценками движка и нужным рейтингом.
// Вывод: белые \t чёрные \t дебют \t первые 9 ходов
#define _GNU_SOURCE
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
int main(void) {
  static char in[1 << 22]; setvbuf(stdin, in, _IOFBF, sizeof in);
  char *l = 0, op[200] = ""; size_t cap = 0; ssize_t k; int w = 0, b = 0;
  while ((k = getline(&l, &cap, stdin)) > 0) {
    if (l[0] == '[') {
      if (!strncmp(l, "[WhiteElo \"", 11)) w = atoi(l + 11);
      else if (!strncmp(l, "[BlackElo \"", 11)) b = atoi(l + 11);
      else if (!strncmp(l, "[Opening \"", 10)) { snprintf(op, sizeof op, "%s", l + 10); char *q = strrchr(op, '"'); if (q) *q = 0; }
      continue;
    }
    if (k < 5) continue;
    if (w >= 900 && w <= 1800 && b >= 900 && b <= 1800) { char *e = memmem(l, k < 200 ? k : 200, "%eval", 5); if (e) { char *c = strstr(l, " 10. "); if (c) *c = 0; else l[strcspn(l, "\n")] = 0; printf("%d\t%d\t%s\t%s\n", w, b, op, l); } }
    w = b = 0; op[0] = 0;
  }
}
