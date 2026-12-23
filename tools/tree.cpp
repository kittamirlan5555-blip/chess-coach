// Дерево дебютов из базы Lichess: сколько раз игроки 1000-1800 сыграли каждый ход. Вход PGN, выход TSV: id родитель ход партий белые ничьи чёрные
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <string>
#include <unordered_map>
#include <vector>
struct Node { int par; char mv[8]; unsigned n, w, d, b; };
static const char *ROOT[] = {"e4 c6", "e4 e5 Nf3", "e4 c5 c3", "e4 e6 d4 d5", "e4 d5 exd5", "e4 d6 d4", "e4 g6 d4", "e4 Nf6 e5", "d4 d5", nullptr};
int main(int ac, char **av) {
  const long MAXG = atol(av[1]); const int MAXS = atoi(av[2]), MINN = ac > 3 ? atoi(av[3]) : 25; time_t t0 = time(0);
  static char in[1 << 24]; setvbuf(stdin, in, _IOFBF, sizeof in);
  std::vector<Node> N; N.push_back({-1, "", 0, 0, 0, 0}); std::unordered_map<unsigned long long, int> H; H.reserve(1 << 24);
  std::vector<std::string> names; std::unordered_map<std::string, int> id; char *l = 0; size_t cap = 0; ssize_t k; int w = 0, b = 0, tc = 0; long g = 0, used = 0;
  while ((k = getline(&l, &cap, stdin)) > 0) {
    if (l[0] == '[') { if (!strncmp(l, "[WhiteElo \"", 11)) w = atoi(l + 11); else if (!strncmp(l, "[BlackElo \"", 11)) b = atoi(l + 11); else if (!strncmp(l, "[TimeControl \"", 14)) tc = atoi(l + 14); continue; }
    if (k < 5) continue;
    g++; bool ok = w >= 1000 && w <= 1800 && b >= 1000 && b <= 1800 && tc >= 180; w = b = tc = 0;
    if (g % 65536 == 0 && (g > MAXG || time(0) - t0 > MAXS)) break;
    if (!ok) continue;
    char *M[22]; int L[22], m = 0; char *p = l, *e = l + k; 
    while (p < e && m < 22) { while (*p == ' ') p++; if (*p == '{') { p = (char *)memchr(p, '}', e - p); if (!p) break; p++; continue; } if (*p >= '0' && *p <= '9') { if (p[1] == '-' || p[1] == '/') break; while (p < e && *p != ' ' && *p != '\n') p++; continue; } if (*p == '\n' || *p == '*' || !*p) break; char *q = p; while (q < e && *q != ' ' && *q != '\n') q++; char *z = q; while (z > p && (z[-1] == '?' || z[-1] == '!')) z--; if (z - p > 7) break; M[m] = p; L[m++] = z - p; p = q; }
    if (m < 6) continue;
    char pre[64]; int o = 0; for (int i = 0; i < 4; i++) { memcpy(pre + o, M[i], L[i]); o += L[i]; pre[o++] = ' '; } pre[o] = 0;
    bool hit = false; for (int i = 0; ROOT[i]; i++) { size_t s = strlen(ROOT[i]); if (!strncmp(pre, ROOT[i], s) && pre[s] == ' ') { hit = true; break; } } if (!hit) continue;
    char *r = e - 1; while (r > l && (*r == '\n' || *r == ' ')) r--; int res = *r == '0' ? 0 : *r == '1' ? 2 : 1; if (*r == '2') res = 1;
    used++; int c = 0; N[0].n++;
    for (int i = 0; i < m; i++) { std::string s(M[i], L[i]); auto it = id.find(s); int v; if (it == id.end()) { v = names.size(); names.push_back(s); id[s] = v; } else v = it->second;
      unsigned long long key = ((unsigned long long)c << 20) | v; auto h = H.find(key); int x; if (h == H.end()) { if (i > 5 && N[c].n < 12) break; x = N.size(); Node q{c, "", 0, 0, 0, 0}; strcpy(q.mv, s.c_str()); N.push_back(q); H[key] = x; } else x = h->second;
      N[x].n++; (res == 0 ? N[x].w : res == 1 ? N[x].d : N[x].b)++; c = x; }
  }
  fprintf(stderr, "партий %ld, подошло %ld, узлов %zu, %ld c\n", g, used, N.size(), (long)(time(0) - t0));
  for (size_t i = 0; i < N.size(); i++) if (N[i].n >= (unsigned)MINN) printf("%zu\t%d\t%s\t%u\t%u\t%u\t%u\n", i, N[i].par, N[i].mv, N[i].n, N[i].w, N[i].d, N[i].b);
}
