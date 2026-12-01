#!/usr/bin/env node
import { parse } from './cli-args.ts';
import { webLookCommand } from './web-look-command.ts';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { ArmError, armCommand, heldLines } from './arms.ts';
import { BACKLOG_FILE, addToBacklog, doneInBacklog, leftBy, openBacklog } from './backlog.ts';
import { heldByBuildRun, readBuildRun } from './build-run.ts';
import { CONTRACTS_DIR, EVIDENCE_DIR, ClaimStatus, Contract, Lane, ShownBy, allContracts, checkFiles, correctedSince, isCheckOf, localDay, notLookedAt, openContracts, owed, plainPath, readContract, renderContract, samePlace, updateContract, writeContract, type Claim } from './contract.ts';
import { keepsAll, pruneEvidence, prunedText } from './prune.ts';
import { diskRoom, roomText } from './room.ts';
import { GAME_PAGE, readGamePage, renderGamePage } from './game.ts';
import { oneRecord, readRecord, renderRecord } from './evolve.ts';
import { FilmError, readFilm, renderFilm } from './film.ts';
import { ElectronError, renderAppLook, renderAppWalk, walkElectron } from './electron.ts';
import { CiteError, seeQuote } from './cite.ts';
import { Basis, LineId, LineStatus, Objection, Other, addAsk as addWorthAsk, addCite, addObjection, allCases, answerObjection, caseFolder, hearAsk, newCase, readCase, removeOther, renderCase, renderCases, setCall, setLine, setOther, setOwner, setRow, standingOf, unanswered, weighCite, withdrawCite, writeCasePage, writeCasesPage } from './worth.ts';
import { BRIEF_FILE, DiveKind, DiveLineId, LineStatus as DiveLineStatus, addSaw, allDives, closeDive, diveFolder, diveRoot, heardFor, ideaPage, newDive, outsideDivesRefused, progressLine, readDive, renderDive, renderDives, seeInFile, setDirection, setDiveLine, writeBrief } from './dive.ts';
import { engineEnv, findTool, hostedSupabaseCall } from './engine.ts';
import { writeEvidencePage } from './evidence.ts';
import { changedSinceFrozen, fingerprint, fingerprints } from './fingerprint.ts';
import { Status, addSaid, latestRound, newRound, noteSaid, readRound, renderRound, writeRoundPage } from './feedback.ts';
import { IMAGE_ASSETS_DIR, ImageError, imageCommand } from './image.ts';
import { EyesError, installApp, lookAt, lookText, restSimulator, runFlow, simulatorRoom, spareSimulator } from './ios.ts';
import { holdDriver } from './ios-hold.ts';
import { downloadsOf, filesOf, leakReport, renderLeaks } from './leaks.ts';
import { lookAtLive, renderLive } from './live.ts';
import { RelayError, loginCommand } from './login-relay.ts';
import { DANGEROUS, changesInCode, classify, renderMigrations } from './migrations.ts';
import { findProducts, overviewPage, renderOverview, viewOf } from './overview.ts';
import { freePort } from './port.ts';
import { COPY_MARK, copyText, endCopy, makeCopy } from './copy.ts';
import { RefsError, refsCommand, refsDir } from './refs.ts';
import { heldSecrets, ownersVault, parseRun, runWithSecrets, setSecret } from './secrets.ts';
import { GATE_LINES, lastRelease, releaseContract, releases, renderReleases, type Gate } from './release.ts';
import { reviewWeb } from './review.ts';
import { renderStrangers, strangers } from './strangers.ts';
import { saysDown, stacksOf, supabaseCommand } from './supabase.ts';
import { Shown, brokenDuring, keptFor, ledgerProblem, recordShown, renderStanding, stampClosed, standing, standingSummary, mendLedger, STANDING_FILE } from './standing.ts';
import { Felt, TrialFinding, TrialKind, Verdict, addAsk, addFinding, addNote, addPersona, latestTrial, newTrial, readTrial, renderTrial, setVerdict, unfinished, writeTrialPage, setCanary } from './trial.ts';
import { planScreens, renderSweep, screensFromArgs, sweepWeb, type Screen } from './sweep.ts';
import { SIZES, renderWalk, walkWeb, type Size, SandboxError, closeBrowser, openBrowser } from './web.ts';

const USAGE = `sz-eyes: launch what was built, look at it, operate it, and put what was seen on one page

  sz-eyes web look <url> [--size phone|tablet|desktop] [--dark] [--wait <text or selector>] [--out <folder>] [--name <n>] [--house] [--json]
        open a page in a headless Chrome of its own and say what is on it: the words, what can be pressed, what it
        logged, and what was measured (text that can be read, controls that can be pressed, nothing cut off)

  sz-eyes web sweep <address> (--hash <id>... | --path <path>... | --from <file>) [--size phone|tablet|desktop] [--dark] [--wait <ms>] [--out <folder>] [--house] [--prototype [--theme-by owner|game]] [--json]
        measure many screens in one browser, each as web look measures it, and say all that was found at once: for
        each screen in the order given, "nothing above minor" or its findings above minor, and its picture kept as
        <out>/<name>-<size>.png (a new folder under the system's temporary folder unless --out is given); then how
        many hold and which do not. --hash <id> is <address>#<id>, changed on the page that is open, not reloaded;
        --path <path> is that path on the address's origin; --from reads one screen a line (#<id>, /<path> or a
        full address). --wait <ms> waits that much more on each screen. A screen that cannot be opened does not
        hold, and the sweep goes on. Exits 1 when a screen does not hold. For every screen of a prototype or a
        product in one go, each at its limits, before saying that no screen is cut off. A screen whose picture
        and words are another's is said to repeat it. --prototype is for a prototype of the design stage (a file
        that opens on an overview, shows each screen alone at its hash, and takes a theme by ?t=<name>): there a
        screen that shows the overview, or repeats another screen, is not shown alone at its address and does not
        hold (the overview itself is measured as the address with no hash); and the background behind most screens in the default theme (the address without ?t=) is measured
        and must be white or a neutral grey (OKLab chroma under 0.005), or dark. A theme chosen by ?t= is not
        judged: a tint is the owner's to press. --theme-by owner says the sweep is of a theme the owner chose,
        before their yes: then no background is measured at all. --theme-by game says the prototype is of a
        game: its scene is painted by the game and has no theme, so no background is measured either

  sz-eyes web do <url> --step "<step>"... [--size ...] [--out <folder>] [--name <n>] [--clock] [--json]
        do things on a page as a person would and keep a picture of what each led to. Steps: tap:<words>,
        type:<field>=<text>, press:<key>, wait:<words>, gone:<words>, see:<words>, shot:<name>, go:<path>,
        read:<name>=<expression> (keep what the page says), expect:<expression> (it must be true in the page),
        hold:<key>=<ms>, run:<ms>, film:<name>=<ms> (with --clock: a picture every frame, 60 a second, for that
        much of the page's time, on a sheet measured as sz-eyes film measures a game's film). Stops at the first step that cannot be done and says why; ends with a look
        at where it arrived. --clock holds the page's own time still, so that a game, or anything that
        moves by itself, does the same thing every time it is asked. Time then passes only with run: and
        hold: (by exactly that much) and while a wait: or gone: waits (a frame at a time, stopping the moment
        the wait ends: what starts with a screen is read where it started, and run: moves it from there).
        Every page, the first and one reached by go: or a press, is started the same way and then held.

  sz-eyes web review <url> [--size phone|tablet|desktop] [--dark] [--round <folder>] [--dir <project>]
        open the running product in a window for the owner: they use it as usual, press 말하기, point at what
        they mean and say it. Ends when they press 끝내기 or close the window, and prints what they said, with
        what each was about and a picture of that moment. Run it in the background and wait for it to end

  sz-eyes web leaks <url> [--path <path>]... [--env <file>]... [--json]      (or: sz-eyes web leaks --dir <built folder> [--env <file>]...)
        read everything a browser is given at those addresses (pages, scripts, styles, API answers, source maps),
        or every file of a built folder, and look for what must stay on the server: the exact values of the
        secrets in the given dotenv files, and the shapes of keys that open something. A value found is never
        printed. Exits 1 when anything leaks

  sz-eyes web strangers <url> --as "<step>"... [--other "<step>"...] [--mark "<words only the first person's data holds>"]...
        [--open <path>]... [--as-header "name: value"]... [--other-header "name: value"]... [--reads-only] [--json]
        can one person get at what another stored? Uses the product as a first person (--as: sign in, then open,
        make and change something of their own), keeps everything their browser asked of a server, and asks for
        the same again as nobody (no session) and as a second person (--other: the steps that sign them in).
        What the first person typed and the second did not marks their data. --open names paths meant to answer
        everyone. On an address people are using, --reads-only. Exits 1 on a finding, or when nothing could be asked

  sz-eyes web live <url> [--commit <sha>] [--at /healthz] [--json]
        ask a service where people reach it: is it up, is it the version that was released (it says its commit
        at --at), is it served as a public service has to be, and what would a person arriving trip on.
        Exits 1 when it is not the service as released

  sz-eyes electron look <app folder> [--window <words of its title or address>] [--out <folder>] [--name <n>] [--arg <arg>]... [--env K=V]... [--data <folder>] [--onscreen] [--json]
  sz-eyes electron do <app folder> --step "<step>"... [the same options]
        start a desktop app built on Electron from its folder (it must be built), look at a window of it and
        operate it with the steps of web do, then close it. window:<words> goes on in another window the app
        opened. The app gets a folder of its own for what it stores, so the owner's real profile is never
        opened and their own copy can stay open; its windows are invisible on their screen and take no click
        or key of theirs (--onscreen shows them, for an app whose layout follows the screen). --data <folder>
        keeps what it stores in a folder of yours instead of one thrown away: run twice on the same folder to
        see what is there after the app is closed and opened again, or put a file there first to start from it.
        --days-later <n> starts it believing it is n days from now (its main process and every window): with
        the same --data, that is a person coming back the next morning or a week on

  sz-eyes ios spare [--type "iPhone 17"] [--name <n>] [--wait <minutes>]
        the eyes' own simulator, made and booted with no window; prints its id. --name gives one of its own to
        work that is done beside other work (two products on one simulator overwrite each other). It is not
        booted beside as many as this Mac holds (sz-eyes ios room): it says which are up, or with --wait waits
        that long for one of them to be rested
  sz-eyes ios room [--json]                              how many simulators this Mac holds at once (its first line,
        the number alone), and which are up now
  sz-eyes ios install <udid> <path.app> --bundle-id <id> [--metro <port>]
        put a built app on it, fresh (a React Native debug build is told which packager to load from)
  sz-eyes ios flow <udid> <flow.yaml> --out <folder> [--video] [-e KEY=VALUE]...
        run a Maestro flow from a copy that cannot write outside <folder>; says each step, keeps screenshots and a film
        (the film stays out of git; the strip of frames beside it is what a claim names). A stop where Maestro
        asked for the screen before the app it had just started was up (the app is running a moment later) is
        told apart from a crash: a flow that had only started, stopped and read is run again by itself, and one
        that had pressed or typed exits 4 and says so: put the product back where the flow starts, run it again
        (exit 4 also when the second run stopped the same way: the machine is too busy, run it again later)
  sz-eyes ios look <udid> [--out <folder>] [--name <n>] [--json]
        what is on its screen: the words and ids in the screen's tree; the words read in a picture of it (what a
        person sees: the tree also holds what is behind a fixed bar or scrolled out of sight); the fields, with
        how a flow presses each (by its id, or by its place when it has none); where the keyboard is and what it
        is in front of; and what of the app shows under the status bar or in the home bar's band. --out keeps the
        picture; --json gives every part with its place in points
  sz-eyes ios rest <udid> [--erase]                      shut it down (and wipe it); take it again with ios spare, which
        hands it over with Safari's first-run tip off (on a wiped simulator the tip covers the "열기" of a link that opens the app)

  sz-eyes contract new <id> --lane S|M|L --request <text> [--target web]... --claim "<id>|<what will be true>|<kind>:<ref>"... [--not "<text>"]... [--risk "<text>"]... [--supersedes "<contract>/<claim>|<why>"]... [--dir <project>]
        --supersedes names a standing claim of earlier work that this work deliberately replaces, and why
  sz-eyes contract freeze <id> [--frozen <path>]... [--dir <project>]
  sz-eyes contract built <id> --launch "<the command that starts it, and where it is seen>" [--dir <project>]
        said by whoever built it, once the product has run in front of them: from then until the close the owner
        can be shown it while it is verified. With no id: the contracts that are built and not closed, each
        with its launch line (exits 1 when there is none): what a session waits on
  sz-eyes contract claim <id> <claim-id> --status proven|refuted|unchecked [--evidence <file under the evidence folder>]... [--note <text>] [--at <commit>] [--dir <project>]
        the verdict keeps the commit the product was at (HEAD; --at when it was shown on a copy made at an earlier one)
  sz-eyes contract judged <id> <claim-id> --verdict yes|no --said "<the owner's words>" [--dir <project>]
        the owner's own verdict on a claim that was left for them to judge (shown by owner), in their words; the
        contract may be closed. Yes: from here it stands, and later work that changes what they saw has to show
        it to them again. No: it is refuted and written down as left to do.
  sz-eyes contract amend <id> --file <a frozen file> --why "<text>" [--no-commit] [--dir <project>]
        record that a frozen check was corrected after the freeze (the arbiter's, never the builder's), and commit
        that file and the contract together, and nothing else; then the contract once more by itself, now that it
        names that commit, so that nothing is left modified. Exits 1 when a commit should have happened and did
        not; a file git ignores is left out and said
  sz-eyes contract supersede <id> <contract>/<claim> --why "<text>" [--dir <project>]
        after the fact: an earlier claim turned out to be replaced by what this contract was asked (the arbiter's)
  sz-eyes contract notice <id> "<what was noticed that no claim covers>" [--evidence <file>]... [--dir <project>]
  sz-eyes contract frozen <id> [--dir <project>]         the files it froze and whether each is still as it was frozen; exits 1 when one changed
  sz-eyes contract carried <id> <claim> [--dir <project>]
        at a look after a fix, before a claim an earlier look proved is left as it is: exits 1, saying why, when it
        has to be run (no verdict or no commit on it, shown false before, its own check changed or corrected since
        the verdict). Otherwise prints the verdict's commit, HEAD and what changed between them: whether that is
        the claim's screen, its rule or a file every claim leans on is read by whoever looks, not by this command
  sz-eyes contract show <id> [--dir <project>]           the contract as the owner reads it
  sz-eyes contract status [--dir <project>]              what open contracts still owe; exits 1 when anything is owed
  sz-eyes contract dispute <id> <claim-id> --ruling "<what the claim says, what is so, where that is read>" [--evidence <file>]...   a claim found false whose own words are wrong: set aside for the owner, words unchanged
  sz-eyes contract add-check <id> --frozen <file>...     a check written after the freeze by whoever verified the claim: held from now on like the rest
  sz-eyes contract close <id> [--accepted "<the owner's words>"] [--dir <project>]
        refuses with what stands in the way: a claim shown false, a claim nobody gave a verdict to, most claims
        not looked at. Only the owner's own words close it over a claim shown false or over claims not looked at
        (--accepted): it is then written down as a known limit, and does not stand. No agent writes those words.
  sz-eyes evidence <id> [--summary <text>] [--took <text>] [--dir <project>]   writes ${EVIDENCE_DIR}/<id>/report.html

  sz-eyes evidence prune <id> [--dry-run] [--dir <project>]
        removes from a closed contract's evidence folder the pictures and films that nothing names: not a claim's
        or a notice's evidence, and not named (the file, a folder above it) in any contract, the standing record,
        the backlog, the progress file, the spec or the map. The page stays. An open contract, or one with a
        claim shown false, keeps everything. --dry-run only says what would go
  sz-eyes standing [--summary|--json] [--dir <project>]
        every claim earlier work proved and the product still has to keep true, with how each is shown, when it
        was last shown to hold, and which of its check files changed since; exits 1 when one is recorded broken
  sz-eyes standing mend [--dir <project>]                during a git merge that conflicts in the record of standing claims: keeps the looks of both sides (the later where both looked at one claim)
  sz-eyes standing record <contract>/<claim> --status holds|broken|unchecked --note "<what was run and what it showed>" [--during <contract being worked on>] [--dir <project>]

  sz-eyes feedback new "<the owner's words>" [--round <folder>] [--dir <project>]
        write down something the owner said in the session (not by pointing); starts a round unless one is given
  sz-eyes feedback show [<round folder>] [--dir <project>]            what was said in a round (the latest by default)
  sz-eyes feedback note <round folder> <n> [--understood "<text>"] [--opinion "<text>"] [--status asked|doing|done|later|declined] [--did "<text>"] [--dir <project>]
        what was understood by it, what you think of it, and what came of it; "later" also writes it to the backlog
  sz-eyes feedback page [<round folder>] [--dir <project>]
        the page the owner reads after a round: each thing said, with the pictures in <round>/<n>/ (before-*, after-*)

  sz-eyes trial new [--dir <project>]                    start a trial: the product used the whole way by stand-ins for the people it is for; prints its folder
  sz-eyes trial person <folder> <id> --who "<who they are and the moment they arrive in>" [--instead "<what they use for this now, and what it costs them>"] [--pays-if "<what would have to be true for them to pay>"] [--voice "<words of a real person in that moment, as they wrote them>"]... [--model opus|sonnet]
  sz-eyes trial note <folder> <person> --when "<첫날|다음 날|3일 뒤|결제 앞|...>" --wanted "<what they wanted>" [--saw "<what the screen gave them>"] [--did "<what they did>"] --felt stuck|lost|fine|glad [--picture <file under the folder>]
  sz-eyes trial verdict <folder> <person> --reached yes|no --returned yes|no|no-pull|untried --pay yes|no|not-yet|never-asked --why "<in their words: what they have now that they did not, and what paying adds>" [--choice pay|free|back|stop] [--tell "<what they would tell a friend it is>"] [--needs "<what would make it a yes>"]
  sz-eyes trial canary <folder> --planted "<a fault put into one person's copy on purpose>" --found yes|no
  sz-eyes trial finding <folder> "<what stands between a person and paying>" --kind block|return|worth|pay --basis seen|guessed --size S|M|L [--evidence <file under the folder>]...
  sz-eyes trial ask <folder> "<a question only real people can answer>"
  sz-eyes trial show [<folder>] [--dir <project>]        the trial as it stands (the latest by default), and what it still lacks
  sz-eyes trial page [<folder>] [--dir <project>]        the page the owner reads; exits 1 while the trial is unfinished

  sz-eyes worth new <id> --service "<for whom, in what moment, it does what>" [--seed "<where the idea came from>"] [--dir <project>]
        start the case for a service: the same lines for every service, each shown or not. Kept in .sz/worth/<id>/
  sz-eyes worth cite <id> <line|others> --url <a public page> --quote "<the words as they stand there>" --shows "<what they show>" [--against] [--by scout|skeptic|lead]
        file words from a page under a line. The page is fetched again here and the words looked for on it:
        a quotation that is not found counts for nothing, and is kept as such. Lines: who, now, pays, gap, switch, reach, edge, price, runs, does, returns, paid.
        Filed again with the same page, words and line, it replaces the earlier one (to correct --shows or --against)
  sz-eyes worth withdraw <id> <cN> --why "<what was wrong with it>"
        whoever filed a quotation takes it back: it stays where the owner reads it and counts for nothing, for or against
  sz-eyes worth other <id> <other-id> --name "<name>" --kind product|workaround [--url <u>] [--price "<what it costs>"] [--sign "<the sign people buy or use it>"] [--cite <cN>]...
        what a person would use for the job instead: the service is judged against these, never against nothing
  sz-eyes worth other <id> <other-id> --remove
        take one out that was named by mistake (never write another thing over its id)
  sz-eyes worth line <id> <line> [--says "<the claim>"] [--status shown|refuted|waived|open] [--basis world|owner|product|stand-in|real] [--note "<text>"]
        what a line claims and where it stands. A line about the world is shown only when enough quotations
        were found on their pages; the owner's own ground is their words in --note; paid is shown by real money only
  sz-eyes worth row <id> <row-id> [--where "<where along the job>"] [--need "<what a person needs there>"] [--kind stake|must|edge|more] [--has <other-id>=yes|no|?]... [--cite <cN>]... [--ours have|thin|lack|not-doing|planned|unknown] [--by "<the standing claim or picture / what it lacks / why not / which milestone>"]
        one row of the whole job: who gives it already and whether this product does. A stake is what two or
        more of the others have, a must what has to be there whoever else has it; "have" is shown by a standing
        claim or a picture, never said; "thin" (there on one screen and no further) says in --by what it lacks
  sz-eyes worth object <id> "<why the case is wrong>" --about <line|whole> --weight fatal|serious|minor [--cite <cN>]...
  sz-eyes worth answer <id> <n> "<what is wrong with the objection, or what was changed>"   |   sz-eyes worth answer <id> <n> --concede
        the skeptic's objections and what became of each. A fatal one that is granted refutes its line
  sz-eyes worth weigh <id> <cN> --supports yes|no --why "<text>"
        what someone who did not file a quotation makes of it, read where it stands: one judged not to
        support its line counts for nothing, and a line is not "go" on quotations nobody else read
  sz-eyes worth ask <id> "<what only real people can answer>" [--test "<the cheapest way to ask>"] [--sample <how many> --go-at <percent> --no-at <percent>]
        said before anyone is asked: how many, and the share that means go and that means no
  sz-eyes worth heard <id> <n> --of <how many were asked> --did <how many did it> [--note "<where the figures were read>"]
        what came back, read by what was said beforehand: go, no, or cannot tell (too few, or in between)
  sz-eyes worth call <id> go|narrow|no --why "<text>"      the call of whoever led the case; "go" is refused while anything stands in its way
  sz-eyes worth owner <id> --call build|not|later --said "<the owner's words>"   their decision, which is theirs alone
  sz-eyes worth show [<id>] [--dir <project>]            one case as it stands, or a line for each case
  sz-eyes worth page [<id>] [--dir <project>]            the page the owner reads: one case, or every case side by side (.sz/worth/index.html)

  sz-eyes dive new <id> --kind app|game|plain --seed "<the owner's first words, as they said them>" [--dir <project>]
        start digging an idea out with the owner, line by line, until it is clear. Kept in .sz/dive/<id>/ of the
        folder it is started in; started in the home folder or in the harness's repository, under ~/.studio-zero/dives/
  sz-eyes dive line <id> <line> [--status open|proposed|settled|waived] [--says "<what the line holds>"] [--said "<the owner's words>"]
        proposed is yours; settled and waived take the owner's words as recorded by the prompt hook or in the
        active Codex thread. Lines: moment, now, core, first, back, not, feel,
        done; for an app also pain, home; for a game also loop, stakes, depth, lens
  sz-eyes dive direction <id> <direction-id> [--name "<a few words>"] [--what "<who, what they do>"] [--status offered|taken|merged|dropped] [--said "<the owner's words>"] [--note "<text>"]
        a way the idea could go, shown to the owner, and what they made of it (taken, merged, dropped: their words)
  sz-eyes dive saw <id> (--url <a public page> | --file <a file the owner gave> [--page <n>]) --quote "<the words as they stand there>" --shows "<what they show>" [--line <line>]
        words read in the world or in the owner's report, looked for where they are said to stand (a PDF on its page)
  sz-eyes dive page <id> [--summary "<the idea in one line>"]   the one page as it stands, to show the owner before the close
  sz-eyes dive close <id> --summary "<the idea in one line>" --said "<the owner's words on the one page>"
        refused while a line is open or only proposed, before three directions were shown and one taken, and
        without the owner's words; writes idea.md, which the next stages read
  sz-eyes dive brief <id> --file <draft.md> --said "<their words>" [--force] [--dir <project>]
  sz-eyes dive brief <id>                                  prints the brief, or says there is none
  sz-eyes dive show [<id>] [--dir <project>]             one dive as it stands (its first lines: the seed, then how many lines are clear), or a line for each:
        the project's own, then those kept outside any product (~/.studio-zero/dives), each with its folder

  sz-eyes game page [--file <page.md>] [--dir <project>] [--json]  is the plan of a game whole: the eight sections of ${GAME_PAGE}, in their
        order, each saying something (what each holds: design.md of the sz:game skill). Names what is missing,
        empty, twice there or out of order, and exits 1 until none is
  sz-eyes film <steam:<app id>[#<n>] | https address of a video | video file | folder of frames> [--at <seconds>]...
        [--frames <n>] [--every <n>] [--fps <n>] [--out <folder>] [--json]
        a game seen frame by frame. A film (a game's store trailer, a video, a recording) is kept with every frame
        measured (brightness, colour, change from the frame before) and a sheet of one frame a shot; it lists the
        flashes and the drops in movement worth looking at (a hit stop, a held pose). --at cuts a sheet of the
        frames in order from those seconds (24, every one unless --every), each with its number, time, change and
        how far the picture shifted, over a line every tenth of its size. A folder of frames (what web do's film:
        step takes) is measured the same way and laid out on one sheet. Films go to the owner's reference library
        (films/) unless --out. Needs ffmpeg
  sz-eyes evolve check [<record.md> | --file <record.md>] [--dir <project>] [--at <YYYY-MM-DD>] [--json]
        is the record of an evolve whole (record.md of the sz:evolve skill): its nine sections, a run or the
        owner's words behind it, its window written out (the day it ran and ninety days before), and no harness
        source older than that window. With no file, the one page under docs/decisions/ that has ## 오늘과 창.
        Paths it names are read against --dir (default: here). Exits 1 until it stands

  sz-eyes room [--json] [--dir <project>]                whole gigabytes free on the disk the project is on (its first line,
        the number alone), and what a milestone has taken there: asked by whoever plans, before anything is built
  sz-eyes sandbox                                        says "sandboxed" when run inside a session's command sandbox (where no browser starts), "open" when not
  sz-eyes backlog [--dir <project>]                      what is written down as known and not done (${BACKLOG_FILE})
  sz-eyes backlog add "<one line, in the owner's language>" [--from "<where it came from>"] [--dir <project>]
  sz-eyes backlog done "<some words of the line>" --by "<the contract or commit that ended it>" [--dir <project>]

  sz-eyes release new --place <name> --url <where people reach it> --commit <sha> --candidate <where the version about to go out answers>
        --check "<how what stands is shown again on the candidate>" --strangers "<how it is shown that others' data cannot be seen>"
        --backup "<...>" --way-back "<the command that puts the previous version back>" --walk "<the one thing, done on what is live>"
        --errors "<what prints the errors recorded since>" [--data "<...>"] [--kept "<...>"] [--previous <sha>] [--env <file>]...
        [--version-at <the path where the service says its commit, when it is not /healthz>]
        [--without "<line>|<why it does not apply>"]... [--claim "<id>|<what will be true>|<kind>:<ref>"]... [--frozen <path>]... [--dir <project>]
        the release gate as a frozen contract: the same lines for every release, each shown ("<kind>:<ref>" or a
        bare command) or waived with a reason the owner reads. Lines: ${GATE_LINES.join(', ')}.
        The rc- lines are shown before the switch, the live- lines after it; verdicts with sz-eyes contract claim
  sz-eyes release check --place <name> [--dir <project>]  a look at what is live now: the live- lines of the last release there, as a new contract
  sz-eyes release back <id> --note "<what was put back and what answers now>" [--dir <project>]   the release was taken back
  sz-eyes release list [--dir <project>]                 what was released where, and what should be answering now

  sz-eyes migrations look [<file.sql>...] [--since <commit>] [--until <commit>] [--json] [--dir <project>]
        read migration files (the ones given, or the .sql files that changed between two commits) and say which
        statements can lose or break what people stored: a drop, a rename, a type change, a required column
        with no default, a rule added to a table that has rows, row security turned off. Exits 1 when there is one

  sz-eyes secret run <NAME>=<vault id>... -- <command>...
        run a command with the owner's keys in its environment, by their names in the vault (the macOS Keychain).
        A key is in no argument, no file and no line of the session: if the command prints it, it is taken out
  sz-eyes secret has <vault id>...                       which of these the vault holds (names only), and for a missing one the line the owner stores it with; exits 1 when one is missing
  sz-eyes secret set <vault id>                          the owner's: puts what comes on stdin in the vault (! pbpaste | sz-eyes secret set host/cloudflare/api-token, typed at this session's prompt: sz-eyes is not on the PATH of their own terminal)

  sz-eyes arm list [--json]
        the arms a product's server can take: services it calls with a key of the owner's (public data, a model
        that reads a picture into fields, sign-in with Kakao and Google), one file each in plugin/skills/backend/arms/.
        Each in a line, with whether the vault holds each of its keys (names only, never a value)
  sz-eyes arm need <name>... [--json]
        the step before building on arms: for each key of theirs the vault does not hold, the owner's steps from the
        arm's file, the line that stores it (! pbpaste | sz-eyes secret set <id>) and what to run next. Exits 1 while
        a key is missing, so that a workflow stops on it, and 0, in one line, when none is. What it prints goes to
        the owner as it stands; only their own words make a missing key an example for now. An arm not in the catalogue
        is named, with the arms there are
  sz-eyes arm check <name> [--json]
        prove the arm's key works: the smallest real call the service allows, made here with the key read from the
        vault. Says "works", or the service's own reason for refusing, and what the call cost where the service
        bills; never the key, never a header. It reaches the service and can cost the owner: run it on their word.
        Exits 1 when it does not work. $SZ_ARMS_DIR is another catalogue, $SZ_ARM_<NAME>_URL another address for
        an arm's calls (both for tests)

  sz-eyes docker <args>...                               the container engine on this machine, reached without touching the owner's settings
  sz-eyes supabase <args>...                             the Supabase stack that runs on this machine for this project (never a hosted one)
        start also wires the stack to the login relay when the owner's Kakao or Google keys are in the vault (read
        there by their names; nobody spells them): each provider switched on with the relay's address as where it
        sends people back, the product's own local addresses allowed as where they land, the secrets handed over by
        environment only, the backend registered with the relay, the relay started. Prints one line: which
        providers are on and the one address the owner registers once with each. With no keys, nothing changes and
        it says which are missing

  sz-eyes login relay start|stop|status
        the one address registered with Kakao and Google for every product built here (http://localhost:49210/oauth/callback,
        or the port in SZ_LOGIN_RELAY_PORT): it passes each person who comes back from a provider on to the
        product's backend that started their sign-in, asking each registered backend's database. start runs it
        detached and starts nothing when it is already up (exits 1, saying what holds the port, when something
        else does); stop ends only the relay; status says whether it is up and which backends are registered.
        Its registry, pid file and log are in ~/.studio-zero/logins ($SZ_LOGINS_DIR). Run it outside the session's
        command sandbox: it reaches the databases through the container engine

  sz-eyes overview [<folder>...] [--out <file.html>]
        several products at once, most urgent first: promises that broke, what waits for the owner's judgement
        (with the evidence page that shows it), and for each product what is live where, when it was last looked
        at there, and what is left. A folder is a project, or holds projects. --out also writes the page

  sz-eyes port                                           a port nothing listens on, from the machine: start what you
        launch on it (PORT=$(sz-eyes port)), keep its process id ($!), and end it by that id. Never choose a
        number (a product that cannot be told a port is started on the one its map names, only when nothing
        listens there), and never end whatever holds a port: other work of the owner's runs on this machine
  sz-eyes copy <folder> [--at <commit>] [--with <path>]... [--dir <project>]
        a copy of the product to run beside it, in a folder outside the project: the files as committed (HEAD, or
        --at), the dependencies as installed (node_modules, cloned), --with what the map says is built and not in
        git (a built folder, a native app's Pods), and a stack name of its own (supabase/config.toml project_id
        with the folder's name), so that it shares no database with the project or another copy. A copy of HEAD
        also gets the checks an open contract holds as the project's folder has them (a flow written at a look, a
        check an arbiter corrected) when the commit does not have them so and their fingerprint is the contract's;
        one that changed with no correction recorded is named and left as committed. Nothing the
        product stored is copied, and it is not a repository. The folder is the last line printed. Launch it
        there the way the map says, on a port from sz-eyes port
  sz-eyes copy <folder> --end
        ends a copy when you are done with it: stops every stack started in it, each by its id as the command
        line keeps them for that folder (a stop run from the folder finds none once the copy has been made a
        repository or its branch has changed), then removes the folder. It refuses a folder sz-eyes copy did not
        make, and keeps the folder when a stack did not stop. A server you started there is yours to end first,
        by its process id

  sz-eyes refs add --kind "<kind of screen or journey>" --product "<name>" --what "<which screen, one line>" --link <the page it came from>
        (--file <picture on disk> | --image <https address of the picture>) --notes <file.md> [--platform ios|android|web] [--lang ko|en|...] [--for <project>] [--json]
        keep a reference: a picture of how a shipped product does a screen, and what is seen in it (--notes, 80
        characters at least: a picture with nothing said about it is not a reference). A picture is downloaded over
        https only, an image of 10 MB at most. The same link or the same picture is kept once, with the newer notes.
        A kind that is new lists the kinds there are: give one of their names when it is the same kind of screen
  sz-eyes refs find [<words>...] [--kind <kind>] [--product <name>] [--json]
        the kept references that have every word (in kind, product, what or notes), with where each picture is and
        the first lines of its notes; with nothing asked, how many are kept of each kind
  sz-eyes refs kinds [--json]                            each kind, how many references it holds, and whether it has a page
  sz-eyes refs kind "<kind>" [--write <file.md>] [--json]
        the page of what a kind's references teach, and its references. After keeping some, read them all and
        rewrite the page from them: --write replaces it, and the page before is kept as <kind>.prev.md
  sz-eyes refs show <id> [--json]                        one reference in full, notes and all
  sz-eyes refs edit <id> [--kind "<kind>"] [--product "<name>"] [--what "<one line>"] [--notes <file.md>] [--platform ios|android|web] [--lang <code>] [--link <address>] [--json]
        put right what is said about a reference: the fields given change, the rest and the id stay. A change of
        kind moves the picture into the new kind's folder (its file name, and so its hash, kept); a kind nobody has
        kept lists the kinds there are, as add does. --notes holds 80 characters at least, as for add; a link
        another reference has is refused (an address is kept once); "" takes out a platform or a language. Prints
        each change as it was and as it is (the notes by how many characters they now hold), and names the kind's
        page, which was written before the change (both kinds' pages when the kind changed). Another picture is
        another reference: remove, then add
  sz-eyes refs remove <id> [--json]
        take a reference out: its line and its picture. Prints all it held, notes and all, and the add that keeps it
        again. Its kind's page still speaks of it; a kind left with no reference keeps its page (the owner's
        writing), and refs kinds lists it with 0
        The library is the owner's own, on this machine ($SZ_REFS_DIR, or ~/.studio-zero/references): pictures of other
        products' screens kept to look at, never put into a product, never committed to a repository, never passed on.
        Its index.jsonl is changed only by these commands, under the lock every other agent writes it under: an edit
        by hand, while others write it, loses their lines

  sz-eyes image find [<words>...] [--kind <kind>] [--json]
        the first thing to run when a screen needs a picture: the pictures of the stock that have every word (in
        kind, what or prompt), each with its id, size, where it is and when it was kept; with nothing asked, how
        many are kept of each kind. When one fits, take it with image use rather than make another
  sz-eyes image use <id> --name <name> [--size <WxH>] [--out <folder>] [--dir <project>] [--json]
        put a picture of the stock in the project as <out>/<name>.<its type> (${IMAGE_ASSETS_DIR} by default), in
        seconds and with nothing spent. --size makes the copy exactly that size with macOS sips (scaled to cover it
        and cut from the middle, never stretched; a WebP comes out a PNG); sips keeps its working copy in the
        system's temporary folder, so a resize runs outside the session's command sandbox. A picture already there
        under that name stays as it was until the new one is whole
  sz-eyes image keep --file <picture> --kind "<kind>" --what "<one line: what is in the picture>" [--prompt "<the words it was made from>"] [--for <project>] [--json]
        bring a picture that already exists into the stock: one made earlier, or the owner's own photograph. PNG,
        JPEG or WebP, read from its bytes. The same picture is kept once ("already kept: <id>")
  sz-eyes image show <id> [--json]                       one picture of the stock in full, prompt and all
  sz-eyes image edit <id> [--kind "<kind>"] [--what "<one line>"] [--prompt "<words>"] [--json]
        put right what is said about a picture of the stock: the fields given change, the rest and the id stay. A
        change of kind moves the picture into the new kind's folder (its file name, and so its hash, kept); a kind
        nobody has kept lists the kinds there are, as keep does. --prompt "" takes out the words it was made from.
        Prints each change as it was and as it is. Another picture is another entry: remove, then keep
  sz-eyes image remove <id> [--json]
        take a picture out of the stock: its line and its file there. A copy put in a project with image use is the
        project's own and stays where it is. Prints all it held and the image keep that brings it back from such a copy
        The stock is the owner's own, on this machine ($SZ_STOCK_DIR, or ~/.studio-zero/stock), outside any
        repository: every picture made for a product, with the words it was made from, so that the next product
        takes it instead of making it again. index.jsonl holds a line a picture; pictures/<kind>/ the pictures. The
        index is changed only by these commands, under the lock every other agent writes it under: an edit by hand,
        while others write it, loses their lines
  sz-eyes image make --prompt "<what it shows and what it is for>" --name <name> --kind "<kind>" --what "<one line: what is in the picture>"
        [--size <WxH>] [--out <folder>] [--dir <project>] [--no-stock] [--json]
        make one original picture for the product's screens, on the subscription the owner already pays for: the
        Codex CLI makes it with its own image generation, signed in with ChatGPT, with every API key kept from it.
        Never through an API that bills for each image, and never any other way: when codex is not installed, not
        signed in, or signed in with an API key, nothing is made, and it says which and what the owner does about it.
        It is written to <out>/<name>.png (${IMAGE_ASSETS_DIR} by default) only when a PNG of exactly the asked size
        came back; a picture already there under that name stays as it was until then. --name: lower-case letters,
        digits and dashes. --size: hero 1600x900, square 1024x1024 (the default), OG 1200x630, share card
        1080x1350, story 1080x1920, favicon or app icon 512x512. No words inside the picture (they are set in HTML,
        and Korean letters come out wrong) and nothing that is someone else's (characters, logos, mascots, a living
        artist's style). One picture takes one to three minutes and is stopped at five: start it in the background
        and go on working; several may run at once under different names. codex keeps what it makes in ~/.codex,
        so run it outside the session's command sandbox. Prints the path, the size and how long it took. Exits 1,
        with nothing made, when codex refuses (its words, such as its own limit reached, are passed on as they are)
        or brings back no picture of exactly that size.
        A copy goes into the stock with its prompt, and its id is printed. --kind says what kind of picture it is
        (face, food, object, place and so on: a new kind lists the kinds there are, give one of their names when it
        is the same kind) and --what says in one line what is in it; both are asked every time. --no-stock leaves
        out a picture that is only right for this one product. When the stock already holds pictures of the kind,
        it says so before codex starts (how many, and the image find that lists them) and goes on
`;


const out = (text: string): void => void process.stdout.write(`${text}\n`);
const baseName = (path: string): string => path.split('/').at(-1)!;
const contractFile = (project: string, id: string): string => join(project, CONTRACTS_DIR, `${id}.json`);

/**
 * Commits a corrected frozen check and the contract that records the correction, and nothing else: `git commit --
 * <paths>` takes those paths as they stand and leaves whatever else is staged or edited as it was. A correction
 * left in the working folder is in no history, in no copy of a closed contract's check, and in no milestone
 * brought in from a folder of its own. (2026-11-26: a correction was recorded and not committed; whoever was told
 * to commit it was not the one who made it.) A file git keeps out is not forced in: it is said, and a copy takes a
 * check its open contract holds from the project's folder. `failed` is a commit that should have happened and did not.
 */
function commitFrozenCheck(project: string, contractId: string, path: string, contractPath: string): { commit: string | null; failed: boolean; said: string } {
  const git = (...args: string[]): { code: number | null; out: string; err: string } => {
    const ran = spawnSync('git', ['-C', project, ...args], { encoding: 'utf8' });
    return { code: ran.status, out: `${ran.stdout ?? ''}`.trim(), err: `${ran.stderr ?? ''}`.trim() };
  };
  if (git('rev-parse', '--git-dir').code !== 0) return { commit: null, failed: false, said: 'not committed: this folder is not a git repository' };
  const check = relative(project, resolve(project, path));
  const record = relative(project, contractPath);
  const tracked = (one: string): boolean => git('ls-files', '--error-unmatch', '--', one).code === 0;
  const ignored = (one: string): boolean => !tracked(one) && git('check-ignore', '-q', '--', one).code === 0;
  if (ignored(check)) return { commit: null, failed: false, said: `git keeps ${check} out (it is ignored): it is not committed. A copy takes a check its open contract holds from this folder` };
  const rel = [check, ...(record === check || ignored(record) ? [] : [record])];
  if (rel.every(tracked) && git('diff', '--quiet', 'HEAD', '--', ...rel).code === 0) {
    const already = git('log', '-1', '--format=%h', '--', check).out;
    return { commit: already === '' ? null : already, failed: false, said: `already committed${already === '' ? '' : ` (${already})`}: there was nothing to commit` };
  }
  for (const one of rel) {
    const added = git('add', '--', one);
    if (added.code !== 0) return { commit: null, failed: true, said: `${one} could not be added to git: ${added.err.split('\n')[0] ?? ''}` };
  }
  const made = git('commit', '-m', `Contract ${contractId}: ${check} corrected in how it checks`, '-m', `Recorded with sz-eyes contract amend on ${record}.`, '--', ...rel);
  if (made.code !== 0) return { commit: null, failed: true, said: `the commit did not happen: ${(made.err || made.out).split('\n')[0] ?? ''}` };
  const head = git('rev-parse', '--short', 'HEAD').out;
  return { commit: head === '' ? null : head, failed: false, said: `committed ${head} (${rel.join(', ')})` };
}
/**
 * Commits the record of a correction once more, alone, after the commit it names has been made. The first commit
 * carries the check and the record; only then is its hash known, and the record is stamped with it. Left at that,
 * the stamp sat outside the commit it named: history's copy of the record had no commit for the correction while
 * the folder's had one, and the record stayed modified for whatever `git add -A` came next. (2026-11-27: `amend`
 * ended 0 with ` M .sz/contracts/m1-split.json` in the working folder. That was the order this command was given
 * the day before.) Nothing else is committed with it. `failed` is this second commit not happening.
 */
function commitRecordOfCorrection(project: string, contractId: string, check: string, record: string, sha: string): { commit: string | null; failed: boolean; said: string } {
  const git = (...args: string[]): { code: number | null; out: string; err: string } => {
    const ran = spawnSync('git', ['-C', project, ...args], { encoding: 'utf8' });
    return { code: ran.status, out: `${ran.stdout ?? ''}`.trim(), err: `${ran.stderr ?? ''}`.trim() };
  };
  // A record git does not track was not in the first commit either (git keeps it out, or it was never added): it
  // is left to whoever commits this work.
  if (git('ls-files', '--error-unmatch', '--', record).code !== 0) return { commit: null, failed: false, said: '' };
  if (git('diff', '--quiet', 'HEAD', '--', record).code === 0) return { commit: null, failed: false, said: '' };
  const made = git('commit', '-m', `Contract ${contractId}: the commit of the correction in ${check} is ${sha}`, '-m', `Recorded with sz-eyes contract amend on ${record}.`, '--', record);
  if (made.code !== 0) return { commit: null, failed: true, said: (made.err || made.out).split('\n')[0] ?? '' };
  const head = git('rev-parse', '--short', 'HEAD').out;
  return { commit: head === '' ? null : head, failed: false, said: '' };
}
const evidenceFolder = (project: string, id: string): string => join(project, EVIDENCE_DIR, id);
/**
 * A file of a contract's evidence as it is kept: relative to that contract's evidence folder. Given with the
 * folder in front, or from the project's root, it is the same file (two verifiers in a row gave it that way
 * and were told "no such file").
 */
const evidencePath = (project: string, id: string, given: string): string => {
  const folder = evidenceFolder(project, id);
  const whole = resolve(project, given);
  if (whole.startsWith(`${folder}/`) && existsSync(whole)) return whole.slice(folder.length + 1);
  return given.replace(/^\.\//, '');
};

/** `<contract>/<claim>|<why>`: a standing claim that a piece of work replaces, and the reason the owner reads. */
function supersedeOf(project: string, key: string, why: string): { contract: string; claim: string; why: string; at: string } {
  const stands = standing(project).stands;
  const found = stands.find((s) => s.key === key.trim());
  if (!found) throw new EyesError(`"${key.trim()}" is not a standing claim, so there is nothing to replace. Standing: ${stands.map((s) => s.key).join(', ') || '(none)'}`);
  if (why.trim().length < 8) throw new EyesError(`say why ${found.key} should no longer be true: what the owner asked that changes it`);
  return { contract: found.contract, claim: found.claim.id, why: why.trim(), at: new Date().toISOString() };
}

/** The files of this project a claim is shown by (`checkFiles`): the words of its check that are there in the folder, or that its contract froze. */
const checksOf = (project: string, contract: Contract, claim: Claim): string[] =>
  checkFiles(claim, (word) => !isAbsolute(word) && !word.split('/').includes('..') && (contract.frozen.includes(word) || existsSync(join(project, word))));

/**
 * Claims that stand proven on a verdict older than a correction of their own check. Whoever corrects a frozen check
 * runs it once, and gives no verdict: the claim is shown again, by the check as corrected, by someone who verifies.
 * Until that verdict is recorded the contract owes it, wherever the work is led from: a workflow that keeps count of
 * the checks its rulings corrected forgets them when it is started again, and a session that starts its own looks
 * keeps no count at all. (2026-11-27: shown on a mock run, which closed a milestone on such a check. In the owner's
 * contracts, each of the 15 corrections made to a claim's check while its contract was open had been followed by a
 * new verdict: this is what happened every time, now held to.)
 */
function unshownSinceCorrected(project: string, contract: Contract): string[] {
  const amendments = amendmentsOf(project);
  return contract.claims
    .filter((claim) => claim.status === 'proven')
    .flatMap((claim) => {
      const corrected = correctedSince(amendments, claim, checksOf(project, contract, claim));
      // No command is given to copy: the verdict is a verifier's, and whoever reads this while closing is not one.
      return corrected.length === 0
        ? []
        : [`${claim.id}: proven before its check was corrected (${[...new Set(corrected.map((amend) => amend.file))].join(', ')}), and not shown since. It is shown again by someone who verifies, by the check as corrected, and its verdict recorded again: not by whoever built, mended, ruled or closes`];
    });
}

/** Every correction recorded in a project, on whichever contract froze the check. */
const amendmentsOf = (project: string): Contract['amendments'] => allContracts(project).flatMap(({ contract }) => contract.amendments);

/** What an open contract owes beyond its own claims: what stood before it and it broke, a frozen check changed behind the guard's back, and a claim not shown since its check was corrected. */
function alsoOwed(project: string, contract: Contract): string[] {
  return [
    ...(contract.closedAt === null ? unshownSinceCorrected(project, contract) : []),
    ...brokenDuring(project, contract.id).map((s) => `${s.key}: stood before this work and is broken now: ${s.claim.says}${s.last?.note ? ` (${s.last.note})` : ''}`),
    ...(contract.closedAt === null ? changedSinceFrozen(project, contract).map((path) => `${path}: changed since the contract was frozen, and no correction by the arbiter is recorded (\`git diff\` shows what; restore it, or have the sz:arbiter agent look at it)`) : []),
  ];
}

/** A contract with one of its claims changed, as a new object: the one that was read is left as it was. */
const withClaim = (contract: Contract, claimId: string, change: (claim: Claim) => Claim): Contract => ({ ...contract, claims: contract.claims.map((claim) => (claim.id === claimId ? change(claim) : claim)) });

/** Nothing is recorded or closed over a record of promises that cannot be read. */
function needLedger(project: string): void {
  const problem = ledgerProblem(project);
  if (problem) throw new EyesError(problem);
}

/** Whether closing this contract is the owner's to say: a claim of it was shown false, or most were not looked at. */
function needsOwnersWord(file: string): boolean {
  try {
    const contract = readContract(file);
    return contract.claims.some((claim) => claim.status === 'refuted') || notLookedAt(contract).most;
  } catch {
    return false;
  }
}

/** Nothing is recorded beside a build run, or after it stopped, except by its own workers (build-run.ts says why). */
function needNoBuildRun(project: string): void {
  const held = heldByBuildRun(project);
  if (held) throw new EyesError(`not recorded: ${held}`);
}

/** The project a folder is a copy of, as `sz-eyes copy` wrote it there ('' when the mark cannot be read), or null where the folder is no copy. */
function copyOf(folder: string): string | null {
  const mark = join(folder, COPY_MARK);
  if (!existsSync(mark)) return null;
  try {
    return String((JSON.parse(readFileSync(mark, 'utf8')) as { of?: unknown }).of ?? '');
  } catch {
    // A mark that cannot be read is still a mark: this folder was made by `sz-eyes copy`.
    return '';
  }
}

/**
 * A word as a shell takes it back whole: quoted wherever it holds more than letters, digits and the plain signs of a
 * path. `=` is not one of those: zsh, the owner's shell, reads a word that begins with it as the path of a command.
 */
const shellWord = (word: string): string => (/^[\w@%+:,./-]+$/.test(word) ? word : `'${word.replace(/'/g, `'\\''`)}'`);

/**
 * Nothing is recorded inside a copy of a product. A copy is not the project: a verdict, a close, a notice, a
 * standing record, a backlog line or the owner's words written there are read by nobody and go when the copy is
 * ended, and a close written there answers "closed" while the project's contract still owes. The refusal names
 * the project and gives the command back as it was given, each word quoted as a shell needs it, with `--dir`:
 * it can be run as it stands. Reading stays open: a copy is where most of the looking is done.
 * (2026-11-27: shown by running it, not met in a run. In a copy, `contract claim` answered `a: proven` over a
 * project whose contract still said unproven, and `contract close` answered `closed: m1-split` over a project
 * whose contract stayed open. In the 2,033 records of the twelve days before, every verifier had entered its copy
 * in a subshell and recorded from the project.)
 */
function refuseInCopy(folder: string, argv: readonly string[]): void {
  const of = copyOf(folder);
  if (of === null) return;
  const said = argv.filter((word, at) => word !== '--dir' && argv[at - 1] !== '--dir').map(shellWord).join(' ');
  // A picture or a log taken inside the copy is not in the project, where the evidence a verdict names is looked for.
  const evidence = argv.includes('--evidence') ? ` The evidence it names is looked for under the project's ${EVIDENCE_DIR}/<contract>/, not here: copy what you kept in this copy there first.` : '';
  throw new EyesError(
    `not recorded: ${folder} is a copy${of === '' ? '' : ` of ${of}`} (sz-eyes copy made it), not the project. Nothing recorded in a copy is read by anyone, and it goes when the copy is ended.${evidence} Record it in the project: run this from the project's folder without --dir, or from here as it stands:\n  sz-eyes ${said} --dir ${of === '' ? "<the project's folder>" : shellWord(of)}`,
  );
}

async function main(argv: string[]): Promise<number> {
  const [area, command, ...rest] = argv;
  if (!area || area === 'help' || area === '--help') {
    out(USAGE);
    return 0;
  }
  if (area === 'web' && command === 'look') {
    out(await webLookCommand(rest));
    return 0;
  }
  if (area === 'web' && command === 'sweep') {
    const a = parse(rest, ['--dark', '--house', '--json', '--prototype']);
    const address = a.words[0];
    const usage = 'sz-eyes web sweep <address> (--hash <id>... | --path <path>... | --from <file>) [--size phone|tablet|desktop] [--dark] [--wait <ms>] [--out <folder>] [--prototype [--theme-by owner|game]]';
    if (!address || !/^(https?|file):\/\//i.test(address)) throw new EyesError(`which page: ${usage}. The address is http… or file://…`);
    const size = (a.one('--size') ?? 'phone') as Size;
    if (!(size in SIZES)) throw new EyesError(`--size is one of ${Object.keys(SIZES).join(', ')}`);
    const waitMs = Number(a.one('--wait') ?? 0);
    if (!Number.isFinite(waitMs) || waitMs < 0) throw new EyesError('--wait <ms>: milliseconds more to wait on each screen (500, 2000)');
    const themeBy = a.one('--theme-by');
    if (themeBy !== undefined && themeBy !== 'owner' && themeBy !== 'designer' && themeBy !== 'game') throw new EyesError('--theme-by is owner, designer or game: owner for a prototype swept in a theme its owner chose and game for the prototype of a game (of neither is a background judged), designer for one swept in the theme it was drawn in');
    if (themeBy !== undefined && !a.has('--prototype')) throw new EyesError('--theme-by goes with --prototype: only of a prototype is a background judged at all');
    let screens: Screen[];
    try {
      // Read from the words as given, not from the flags: the order across --hash, --path and --from is the order measured.
      screens = planScreens(address, screensFromArgs(rest));
    } catch (err) {
      throw new EyesError(err instanceof Error ? err.message : String(err));
    }
    if (screens.length === 0) throw new EyesError(`which screens: ${usage}`);
    const swept = await sweepWeb(address, screens, { size, dark: a.has('--dark'), house: a.has('--house'), prototype: a.has('--prototype'), ...(themeBy ? { themeBy } : {}), waitMs, ...(a.one('--out') ? { out: resolve(a.one('--out')!) } : {}) });
    out(a.has('--json') ? JSON.stringify(swept, null, 2) : renderSweep(swept));
    return swept.notHolding.length > 0 ? 1 : 0;
  }
  if (area === 'web' && command === 'do') {
    const a = parse(rest, ['--dark', '--house', '--json', '--clock']);
    const url = a.words[0];
    const steps = a.all('--step');
    if (!url || steps.length === 0) throw new EyesError('sz-eyes web do <url> --step "tap:<words>" --step "type:<field>=<text>" ... [--out <folder>]');
    const size = (a.one('--size') ?? 'phone') as Size;
    if (!(size in SIZES)) throw new EyesError(`--size is one of ${Object.keys(SIZES).join(', ')}`);
    const walk = await walkWeb(url, steps, { size, dark: a.has('--dark'), house: a.has('--house'), clock: a.has('--clock'), ...(a.one('--wait') ? { waitFor: a.one('--wait')! } : {}), ...(a.one('--out') ? { out: resolve(a.one('--out')!) } : {}), ...(a.one('--name') ? { name: a.one('--name')! } : {}) });
    out(a.has('--json') ? JSON.stringify(walk, null, 2) : renderWalk(walk, steps.length));
    return walk.passed ? 0 : 1;
  }
  if (area === 'web' && command === 'leaks') {
    const a = parse(rest, ['--json']);
    const dir = a.one('--dir');
    const url = a.words[0];
    if (!dir && !url) throw new EyesError('sz-eyes web leaks <url> [--path <path>]... [--env <file>]...   or   sz-eyes web leaks --dir <built folder> [--env <file>]...');
    let report;
    try {
      if (dir) report = leakReport(filesOf(resolve(dir)), a.all('--env').map((file) => resolve(file)));
      else {
        const served = await downloadsOf(url!, a.all('--path'));
        if (served.files.length === 0) throw new Error(`nothing was downloaded from ${url}: is it up?`);
        report = leakReport(served.files, a.all('--env').map((file) => resolve(file)), { strays: served.strays, maps: served.maps });
      }
    } catch (err) {
      throw new EyesError(err instanceof Error ? err.message.split('\n')[0]! : String(err));
    }
    out(a.has('--json') ? JSON.stringify(report, null, 2) : renderLeaks(report, dir ? resolve(dir) : url!));
    return report.leaks.length > 0 ? 1 : 0;
  }
  if (area === 'web' && command === 'strangers') {
    const a = parse(rest, ['--json', '--reads-only']);
    const url = a.words[0];
    if (!url || a.all('--as').length === 0) throw new EyesError('sz-eyes web strangers <url> --as "<step>"... [--other "<step>"...]: the steps sign a first person in and use the product as them');
    const headers = (flag: string): Record<string, string> => Object.fromEntries(a.all(flag).map((text) => [text.slice(0, text.indexOf(':')).trim().toLowerCase(), text.slice(text.indexOf(':') + 1).trim()]));
    const report = await strangers(url, { as: a.all('--as'), other: a.all('--other'), asHeaders: headers('--as-header'), otherHeaders: headers('--other-header'), marks: a.all('--mark'), open: a.all('--open'), readsOnly: a.has('--reads-only') }).catch((err: unknown) => {
      throw new EyesError(`the product could not be used at ${url}: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
    });
    out(a.has('--json') ? JSON.stringify(report, null, 2) : renderStrangers(report, url));
    return report.findings.length > 0 || report.stopped !== null || report.reads + report.changes === 0 ? 1 : 0;
  }
  if (area === 'web' && command === 'live') {
    const a = parse(rest, ['--json']);
    const url = a.words[0];
    if (!url) throw new EyesError('sz-eyes web live <url> [--commit <sha>] [--at /healthz]');
    const look = await lookAtLive(url, { ...(a.one('--commit') ? { commit: a.one('--commit')! } : {}), ...(a.one('--at') ? { at: a.one('--at')! } : {}) });
    out(a.has('--json') ? JSON.stringify(look, null, 2) : renderLive(look));
    return look.problems.length > 0 ? 1 : 0;
  }
  if (area === 'migrations' && command === 'look') {
    const a = parse(rest, ['--json']);
    const project = resolve(a.one('--dir') ?? '.');
    const until = a.one('--until') ?? null;
    let files: { file: string; sql: string }[];
    if (a.words.length > 0) files = a.words.map((file) => ({ file, sql: readFileSync(resolve(project, file), 'utf8') }));
    else {
      const since = a.one('--since');
      if (!since) throw new EyesError('sz-eyes migrations look <file.sql>...   or   sz-eyes migrations look --since <commit> [--until <commit>]');
      const names = spawnSync('git', ['-C', project, 'diff', '--name-only', '--diff-filter=AMR', since, until ?? 'HEAD', '--', '*.sql'], { encoding: 'utf8' });
      if (names.status !== 0) throw new EyesError(`the migration files that changed since ${since} could not be listed: ${(names.stderr ?? '').trim().split('\n')[0]}`);
      files = names.stdout.split('\n').filter(Boolean).map((file) => ({ file, sql: until ? spawnSync('git', ['-C', project, 'show', `${until}:${file}`], { encoding: 'utf8' }).stdout : readFileSync(join(project, file), 'utf8') }));
    }
    // Between two commits, what the code itself was given to say to the database is read as well.
    const since = a.words.length === 0 ? a.one('--since') : undefined;
    const written = since ? changesInCode(spawnSync('git', ['-C', project, 'diff', '-U0', since, until ?? 'HEAD'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).stdout ?? '') : [];
    const steps = [...classify(files), ...written];
    out(a.has('--json') ? JSON.stringify(steps, null, 2) : renderMigrations(steps, files.map((f) => f.file)));
    return steps.some((step) => DANGEROUS.includes(step.kind)) ? 1 : 0;
  }
  if (area === 'secret') {
    const words = argv.slice(2);
    try {
      if (command === 'run') {
        const { bindings, command: toRun } = parseRun(words);
        return await runWithSecrets(ownersVault(), bindings, toRun);
      }
      if (command === 'has') {
        if (words.length === 0) throw new Error('sz-eyes secret has <vault id>...');
        const held = await heldSecrets(ownersVault(), words);
        out(heldLines(held));
        return held.every((entry) => entry.held) ? 0 : 1;
      }
      if (command === 'set') {
        if (words.length !== 1) throw new Error('sz-eyes secret set <vault id>   (the value comes on stdin: pbpaste | sz-eyes secret set <id>)');
        if (process.stdin.isTTY) throw new Error('the value comes on stdin, so that it is never typed where it is kept: pbpaste | sz-eyes secret set <id>');
        let value = '';
        for await (const chunk of process.stdin) value += chunk;
        await setSecret(ownersVault(), words[0]!, value);
        out(`in the vault: ${words[0]}`);
        return 0;
      }
    } catch (err) {
      throw new EyesError(err instanceof Error ? err.message : String(err));
    }
  }
  if (area === 'arm') {
    const done = await armCommand(command, rest, { store: ownersVault(), env: process.env }).catch((err: unknown) => {
      throw err instanceof ArmError ? new EyesError(err.message) : err;
    });
    out(done.text);
    return done.code;
  }
  if (area === 'docker' || area === 'supabase') {
    const args = argv.slice(1);
    const tool = findTool(area);
    if (!tool) throw new EyesError(area === 'docker' ? 'no container engine was found on this machine (OrbStack or Docker)' : 'the Supabase command line was not found: brew install supabase/tap/supabase');
    if (area === 'supabase') {
      const hosted = hostedSupabaseCall(args);
      if (hosted) throw new EyesError(`not passed on: ${hosted}. This door opens only on the stack that runs on this machine. A hosted project is the owner's and is reached with their own \`supabase\`, by the steps of a release (sz:ship).`);
      return supabaseCommand(args, { tool, env: process.env, cwd: process.cwd(), store: ownersVault(), out: (text) => void process.stdout.write(text), err: (text) => void process.stderr.write(text) });
    }
    const ran = spawnSync(tool, args, { stdio: 'inherit', env: engineEnv() });
    return ran.status ?? 1;
  }
  if (area === 'login') {
    const done = await loginCommand(command, rest).catch((err: unknown) => {
      throw err instanceof RelayError ? (err.sandboxed ? new SandboxError(err.message) : new EyesError(err.message)) : err;
    });
    out(done.text);
    return done.code;
  }
  if (area === 'release') {
    const a = parse(rest, []);
    const project = resolve(a.one('--dir') ?? '.');
    const now = new Date().toISOString();
    const git = (...args: string[]): { ok: boolean; text: string } => {
      const ran = spawnSync('git', ['-C', project, ...args], { encoding: 'utf8' });
      return { ok: ran.status === 0, text: `${ran.stdout ?? ''}`.trimEnd() };
    };
    if (command === 'list') {
      out(renderReleases(project));
      return 0;
    }
    if (command === 'back') {
      const id = a.words[0];
      const note = (a.one('--note') ?? '').trim();
      if (!id || note.length < 12) throw new EyesError('sz-eyes release back <id> --note "<what was put back and what answers now>"');
      const file = contractFile(project, id);
      if (!existsSync(file)) throw new EyesError(`no such release: ${id}`);
      const back = updateContract(file, (contract) => {
        if (!contract.release || contract.release.candidate === null) throw new EyesError(`${id} is not a release`);
        if (contract.release.takenBack) throw new EyesError(`${id} was already taken back at ${contract.release.takenBack.at}`);
        return { ...contract, release: { ...contract.release, takenBack: { at: now, note } }, closedAt: contract.closedAt ?? now };
      });
      const release = back.release!;
      addToBacklog(project, [{ text: `출하 ${id}(${release.commit.slice(0, 7)})를 되돌렸다: ${note}`, from: id }]);
      out(`taken back: ${id}. ${lastRelease(project, release.place) ? `What should answer at ${release.place} now: ${lastRelease(project, release.place)!.release!.commit.slice(0, 7)}` : `Nothing released to ${release.place} stands now`}. Written to ${BACKLOG_FILE}.`);
      return 0;
    }
    const place = a.one('--place');
    if (!place) throw new EyesError('which place: --place <the name the map gives where the product runs for people>');
    const open = openContracts(project).map((entry) => entry.contract);
    const openRelease = open.find((c) => c.release?.place === place);
    if (openRelease) throw new EyesError(`${openRelease.id} is still open for ${place}: finish it (sz-eyes contract close ${openRelease.id}) or take it back (sz-eyes release back ${openRelease.id} --note ...) first`);
    const extraClaims = a.all('--claim').map((text) => {
      const [claimId = '', says = '', how = ''] = text.split('|').map((part) => part.trim());
      const at = how.indexOf(':');
      return { id: claimId, says, shownBy: ShownBy.parse({ kind: how.slice(0, at), ref: how.slice(at + 1).trim() }) };
    });
    const frozen = a.all('--frozen');
    const missing = frozen.filter((path) => !existsSync(join(project, path)));
    if (missing.length > 0) throw new EyesError(`not there to freeze: ${missing.join(', ')}`);
    const idFree = (wanted: string): string => {
      for (let n = 1; ; n++) {
        const id = n === 1 ? wanted : `${wanted}-${n}`;
        if (!existsSync(contractFile(project, id))) return id;
      }
    };
    let contract: Contract;
    if (command === 'check') {
      const last = lastRelease(project, place);
      if (!last) throw new EyesError(`nothing released to ${place} stands, so there is nothing to look at again. Releases: ${renderReleases(project)}`);
      const kept = (id: string): boolean => id.startsWith('live-') && id !== 'live-kept';
      contract = { ...last, id: idFree(`live-${localDay(now)}`), request: `${place}에 살아 있는 것 점검 (${last.release!.commit.slice(0, 7)}, ${last.id}로 내보낸 것)`, claims: last.claims.filter((claim) => kept(claim.id)).map((claim) => ({ ...claim, status: 'unproven', evidence: [], note: '', at: null, commit: null, refutedCount: 0 })), notDoing: last.notDoing.filter((line) => kept(line)), noticed: [], amendments: [], frozenAt: now, createdAt: now, closedAt: null, release: { ...last.release!, candidate: null, previous: null } };
    } else if (command === 'new') {
      const url = a.one('--url');
      const given = a.one('--commit');
      const candidate = a.one('--candidate');
      if (!url || !given || !candidate) throw new EyesError('sz-eyes release new --place <name> --url <where people reach it> --commit <sha> --candidate <where the version about to go out answers> ... (sz-eyes help)');
      const notProven = open.filter((c) => c.release === null);
      if (notProven.length > 0) throw new EyesError(`work is still open: ${notProven.map((c) => c.id).join(', ')}. A release goes out from work that is closed: what it holds has been proven, or it is not in the release.`);
      const commit = git('rev-parse', '--verify', `${given}^{commit}`);
      if (!commit.ok) throw new EyesError(`${given} is not a commit of ${project}: a release names the commit that goes out`);
      // Each line is two status letters, a space, and the path.
      const dirty = git('status', '--porcelain', '--', '.', ':(exclude).sz').text.split('\n').filter((line) => line.trim() !== '');
      if (dirty.length > 0) throw new EyesError(`there are changes that are in no commit (${dirty.slice(0, 5).map((line) => line.slice(3)).join(', ')}${dirty.length > 5 ? ', ...' : ''}). What goes out is a commit: commit them or put them aside, or what answers will not be ${commit.text.slice(0, 7)}.`);
      const without = new Map(a.all('--without').map((text) => [text.slice(0, Math.max(0, text.indexOf('|'))).trim() || text.trim(), text.includes('|') ? text.slice(text.indexOf('|') + 1) : ''] as const));
      const previous = a.one('--previous') ?? lastRelease(project, place)?.release!.commit ?? null;
      const migrations = previous === null ? [] : git('diff', '--name-only', '--diff-filter=AMR', previous, commit.text, '--', '*.sql').text.split('\n').filter((line) => line.trim() !== '');
      // A product that changes the shape of its data from its own code has no .sql file to show for it.
      const inCode = previous === null ? [] : changesInCode(spawnSync('git', ['-C', project, 'diff', '-U0', previous, commit.text], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).stdout ?? '');
      for (const file of new Set(inCode.map((change) => change.file))) if (!migrations.includes(file)) migrations.push(file);
      const g: Gate = { place, url, commit: commit.text, previous, migrations, versionAt: a.one('--version-at') ?? null, candidate, check: a.one('--check') ?? null, strangers: a.one('--strangers') ?? null, data: a.one('--data') ?? null, backup: a.one('--backup') ?? null, wayBack: a.one('--way-back') ?? null, walk: a.one('--walk') ?? null, errors: a.one('--errors') ?? null, kept: a.one('--kept') ?? null, env: a.all('--env') };
      try {
        contract = releaseContract(project, idFree(`release-${releases(project).filter((c) => c.release!.candidate !== null).length + 1}`), g, { without, claims: extraClaims, frozen, now });
      } catch (err) {
        throw new EyesError(err instanceof Error ? err.message : String(err));
      }
    } else throw new EyesError('sz-eyes release new|check|back|list (sz-eyes help)');
    const file = contractFile(project, contract.id);
    writeContract(file, Contract.parse(contract));
    out(`${file}\n\n${renderContract(Contract.parse(contract))}\nIt is frozen. ${contract.release!.candidate === null ? 'Have each line shown on what is live' : 'Have the rc- lines shown on the candidate before the switch, and the live- lines on what people reach after it'}: sz-eyes contract claim ${contract.id} <line> --status ...`);
    return 0;
  }
  if (area === 'electron' && (command === 'look' || command === 'do')) {
    const a = parse(rest, ['--json', '--onscreen', '--house']);
    const folder = a.words[0];
    const steps = a.all('--step');
    if (!folder || (command === 'do' && steps.length === 0)) throw new EyesError('sz-eyes electron look <app folder> [--window <words>]   or   sz-eyes electron do <app folder> --step "<step>"...');
    const env = Object.fromEntries(a.all('--env').map((pair) => [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]));
    const days = Number(a.one('--days-later') ?? 0);
    if (!Number.isFinite(days)) throw new EyesError('--days-later <n>: a number of days (1, 7, 0.5)');
    const walk = await walkElectron(resolve(folder), command === 'do' ? steps : [], { args: a.all('--arg'), env, onscreen: a.has('--onscreen'), house: a.has('--house'), ...(a.one('--window') ? { window: a.one('--window')! } : {}), ...(a.one('--out') ? { out: resolve(a.one('--out')!) } : {}), ...(a.one('--name') ? { name: a.one('--name')! } : {}), ...(a.one('--electron') ? { executablePath: resolve(a.one('--electron')!) } : {}), ...(a.one('--data') ? { data: resolve(a.one('--data')!) } : {}), ...(days !== 0 ? { daysLater: days } : {}) }).catch((err: unknown) => {
      throw err instanceof ElectronError ? new EyesError(err.message) : err;
    });
    if (command === 'look') out(a.has('--json') ? JSON.stringify(walk.end, null, 2) : renderAppLook(walk.end));
    else out(a.has('--json') ? JSON.stringify(walk, null, 2) : renderAppWalk(walk, steps.length));
    return walk.passed ? 0 : 1;
  }
  if (area === 'web' && command === 'review') {
    const a = parse(rest, ['--dark']);
    const url = a.words[0];
    if (!url) throw new EyesError('which page: sz-eyes web review <url>');
    const size = (a.one('--size') ?? 'phone') as Size;
    if (!(size in SIZES)) throw new EyesError(`--size is one of ${Object.keys(SIZES).join(', ')}`);
    const project = resolve(a.one('--dir') ?? '.');
    // The owner's words are a record like any other: said over a copy of the product, they are kept in the project.
    refuseInCopy(project, argv);
    const folder = a.one('--round') ? resolve(a.one('--round')!) : newRound(project, new Date().toISOString());
    if (!existsSync(join(folder, 'items.json'))) throw new EyesError(`${folder} is not a round of feedback (it has no items.json). Leave --round out to start one.`);
    out(`a window is open on ${url} for the owner: they press 말하기, point at what they mean and say it; this ends when they press 끝내기 or close the window. Round: ${folder}`);
    const round = await reviewWeb(url, folder, { size, dark: a.has('--dark') }).catch((err: unknown) => {
      throw new EyesError(`the window could not be opened on ${url}: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
    });
    out(`\n${renderRound(round, folder)}`);
    return 0;
  }
  if (area === 'feedback') {
    const a = parse(rest, []);
    const project = resolve(a.one('--dir') ?? '.');
    if (command === 'new' || command === 'note' || command === 'page') refuseInCopy(project, argv);
    const now = new Date().toISOString();
    if (command === 'new') {
      const said = a.words.join(' ').trim();
      if (said === '') throw new EyesError('sz-eyes feedback new "<the owner\'s words>" [--round <folder>]');
      const folder = a.one('--round') ? resolve(a.one('--round')!) : newRound(project, now);
      if (!existsSync(join(folder, 'items.json'))) throw new EyesError(`${folder} is not a round of feedback (it has no items.json). Leave --round out to start one.`);
      const item = addSaid(folder, { said, at: now });
      out(`${folder}\nitem ${item.n}. Pictures of it go in ${join(folder, String(item.n))}/ (before-<size>.png, after-<size>.png)`);
      return 0;
    }
    const given = command === 'note' ? a.words[0] : a.words[0];
    const folder = given ? resolve(given) : latestRound(project);
    if (!folder || !existsSync(join(folder, 'items.json'))) throw new EyesError(given ? `${given} is not a round of feedback (it has no items.json)` : 'no round of feedback has been started in this project');
    if (command === 'show') {
      out(renderRound(readRound(folder), folder));
      return 0;
    }
    if (command === 'page') {
      out(writeRoundPage(folder));
      return 0;
    }
    if (command === 'note') {
      const n = Number(a.words[1]);
      if (!given || !Number.isInteger(n)) throw new EyesError('sz-eyes feedback note <round folder> <n> [--understood ..] [--opinion ..] [--status ..] [--did ..]');
      const patch = {
        ...(a.one('--understood') ? { understood: a.one('--understood')! } : {}),
        ...(a.one('--opinion') ? { opinion: a.one('--opinion')! } : {}),
        ...(a.one('--did') ? { did: a.one('--did')! } : {}),
        ...(a.one('--status') ? { status: Status.parse(a.one('--status')) } : {}),
      };
      try {
        const item = noteSaid(project, folder, n, patch);
        out(`${n}: ${item.status}`);
      } catch (err) {
        throw new EyesError(err instanceof Error ? err.message : String(err));
      }
      return 0;
    }
  }
  if (area === 'ios') {
    const a = parse(rest, ['--video', '--erase', '--json']);
    if (command === 'spare') {
      out(await spareSimulator({ ...(a.one('--type') ? { type: a.one('--type')! } : {}), ...(a.one('--name') ? { name: a.one('--name')! } : {}), ...(a.one('--wait') ? { waitMs: Number(a.one('--wait')) * 60_000 } : {}) }));
      return 0;
    }
    if (command === 'room') {
      const room = await simulatorRoom();
      // The number alone on the first line: whoever plans reads it there.
      out(a.has('--json') ? JSON.stringify(room) : `${room.holds}\nthis Mac holds ${room.holds} simulator${room.holds === 1 ? '' : 's'} at once (${room.memoryGb} GB of memory, ${room.cores} cores). ${room.up === null ? 'Which are up could not be asked (inside a command sandbox the simulator\'s service is out of reach)' : room.up.length === 0 ? 'None is up' : `Up now (${room.up.length}): ${room.up.map((d) => `${d.name} (${d.udid})`).join(', ')}`}`);
      return 0;
    }
    if (command === 'hold') {
      // Not for a person to type: the look and the flow start it when a simulator has no driver held up.
      if (!a.words[0]) throw new EyesError('sz-eyes ios hold <udid>');
      return holdDriver(a.words[0], { say: out });
    }
    const udid = a.words[0];
    if (!udid) throw new EyesError('which simulator: give the id sz-eyes ios spare printed');
    if (command === 'install') {
      const bundleId = a.one('--bundle-id');
      if (!a.words[1] || !bundleId) throw new EyesError('sz-eyes ios install <udid> <path.app> --bundle-id <id> [--metro <port>]');
      await installApp(udid, resolve(a.words[1]), { bundleId, ...(a.one('--metro') ? { metroPort: Number(a.one('--metro')) } : {}) });
      out(`installed ${basename(a.words[1])} on ${udid}`);
      return 0;
    }
    if (command === 'flow') {
      if (!a.words[1] || !a.one('--out')) throw new EyesError('sz-eyes ios flow <udid> <flow.yaml> --out <folder> [--video] [-e KEY=VALUE]');
      const env = Object.fromEntries(a.all('-e').map((pair) => [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]));
      const result = await runFlow(udid, resolve(a.words[1]), { out: resolve(a.one('--out')!), env, video: a.has('--video') });
      out(`${result.passed ? 'PASSED' : 'FAILED'} ${basename(result.flow)} in ${result.seconds}s, ${result.steps.filter((s) => s.state === 'completed').length} of ${result.steps.length} steps completed`);
      if (result.failed) out(`stopped at: ${result.failed}`);
      // Whose stop it was, in a line: a verifier is not to find it out again from Maestro's log.
      const twice = result.early?.again ? `the first run stopped at "${result.early.step}" because Maestro asked for the screen before the app it had just started was up (the app was running a moment later: no crash). The flow had only started, stopped and read, so it was run again from its start` : '';
      if (twice && result.passed) out(`run twice: ${twice}; what is above is the second run.`);
      if (twice && !result.passed && !result.early!.both) out(`run twice: ${twice}; the second run, above, stopped for a reason of its own.`);
      if (twice && result.early!.both) out(`not the product's: ${twice}, and the second run stopped the same way. The machine is too busy for the app to start before Maestro asks: run the flow again when less is running beside it. (exit 4)`);
      if (result.early && !result.early.again) out(`not the product's: Maestro asked for the screen before the app it had just started was up (the app was running a moment later: no crash). The flow had already pressed or typed before that, so it was not run again here: put the product back where the flow starts and run it again. (exit 4)`);
      if (result.screenshots.length > 0) out(`screenshots:\n${result.screenshots.map((file) => `  ${file}`).join('\n')}`);
      if (result.filmstrip) out(`film: ${result.filmstrip}`);
      if (result.video) out(`video: ${result.video}`);
      if (!result.passed) out(`\nthe end of Maestro's own words:\n${result.log.split('\n').slice(-25).join('\n')}`);
      // 4: the stop was Maestro's, not the product's, and the flow is to be run again by whoever ran it.
      return result.passed ? 0 : result.early && (!result.early.again || result.early.both) ? 4 : 1;
    }
    if (command === 'look') {
      const folder = a.one('--out') ? resolve(a.one('--out')!) : null;
      const look = await lookAt(udid, folder ? { shot: join(folder, `${a.one('--name') ?? 'look'}.png`) } : {});
      out(a.has('--json') ? JSON.stringify(look, null, 1) : lookText(look));
      return 0;
    }
    if (command === 'rest') {
      await restSimulator(udid, { erase: a.has('--erase') });
      out(`${udid} is shut down${a.has('--erase') ? ' and wiped' : ''}`);
      return 0;
    }
  }
  if (area === 'standing') {
    const a = parse(command === 'record' || command === 'mend' ? rest : argv.slice(1), ['--summary', '--json']);
    const project = resolve(a.one('--dir') ?? '.');
    if (command === 'record' || command === 'mend') refuseInCopy(project, argv);
    if (command === 'record' || command === 'mend') needNoBuildRun(project);
    if (command === 'mend') {
      try {
        out(`${STANDING_FILE}: the looks of both sides kept, ${mendLedger(project)} claim(s). Add it and conclude the merge; then show the claims again on the merged product`);
      } catch (err) {
        throw new EyesError(err instanceof Error ? err.message : String(err));
      }
      return 0;
    }
    if (command === 'record') {
      const key = a.words[0];
      const note = (a.one('--note') ?? '').trim();
      const during = a.one('--during') ?? null;
      if (!key) throw new EyesError('sz-eyes standing record <contract>/<claim> --status holds|broken|unchecked --note "<what was run and what it showed>" [--during <contract>]');
      if (note.length < 8) throw new EyesError('say what was run or looked at and what it showed: --note "<...>"');
      if (during !== null && !existsSync(contractFile(project, during))) throw new EyesError(`--during ${during}: no such contract`);
      needLedger(project);
      const status = Shown.shape.status.parse(a.one('--status'));
      try {
        recordShown(project, key, { status, note, during, at: new Date().toISOString() });
      } catch (err) {
        throw new EyesError(err instanceof Error ? err.message : String(err));
      }
      out(`${key}: ${status}`);
      return 0;
    }
    const problem = ledgerProblem(project);
    if (a.has('--summary')) {
      const line = problem ?? standingSummary(project);
      if (line) out(line);
      return 0;
    }
    if (problem) {
      out(problem);
      return 1;
    }
    if (a.has('--json')) {
      out(JSON.stringify(standing(project), null, 2));
      return 0;
    }
    out(renderStanding(project));
    return standing(project).stands.some((s) => s.last?.status === 'broken') ? 1 : 0;
  }
  if (area === 'overview') {
    const a = parse(argv.slice(1), []);
    const products = findProducts(a.words.length > 0 ? a.words : ['.']).flatMap((dir) => viewOf(dir) ?? []);
    out(renderOverview(products));
    if (a.one('--out')) {
      const file = resolve(a.one('--out')!);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, overviewPage(products, new Date().toISOString()));
      out(`\n${file}`);
    }
    return 0;
  }
  if (area === 'trial') {
    const a = parse(rest, []);
    const project = resolve(a.one('--dir') ?? '.');
    const now = new Date().toISOString();
    try {
      if (command === 'new') {
        out(newTrial(project, now));
        return 0;
      }
      if (command === 'show' || command === 'page') {
        const folder = a.words[0] ? resolve(a.words[0]) : latestTrial(project);
        if (!folder || !existsSync(join(folder, 'trial.json'))) throw new Error(a.words[0] ? `${a.words[0]} is not a trial (it has no trial.json)` : 'no trial has been started in this project: sz-eyes trial new');
        if (command === 'show') {
          out(renderTrial(readTrial(folder), folder));
          return 0;
        }
        const left = unfinished(readTrial(folder));
        out(writeTrialPage(folder));
        if (left.length > 0) out(`not finished, and the page says so:\n${left.map((line) => `  - ${line}`).join('\n')}`);
        return left.length > 0 ? 1 : 0;
      }
      const folder = a.words[0] ? resolve(a.words[0]) : '';
      if (!folder || !existsSync(join(folder, 'trial.json'))) throw new Error(`which trial: give the folder sz-eyes trial new printed${a.words[0] ? ` (${a.words[0]} has no trial.json)` : ''}`);
      if (command === 'person') {
        addPersona(folder, { id: a.words[1] ?? '', who: a.one('--who') ?? '', instead: a.one('--instead') ?? '', paysIf: a.one('--pays-if') ?? '', voices: a.all('--voice'), model: a.one('--model') ?? '' });
        out(`person: ${a.words[1]}`);
        return 0;
      }
      if (command === 'note') {
        addNote(folder, { persona: a.words[1] ?? '', when: a.one('--when') ?? '', wanted: a.one('--wanted') ?? '', saw: a.one('--saw') ?? '', did: a.one('--did') ?? '', felt: Felt.parse(a.one('--felt')), picture: a.one('--picture') ?? null, at: now });
        out(`noted for ${a.words[1]}`);
        return 0;
      }
      if (command === 'verdict') {
        setVerdict(folder, Verdict.parse({ persona: a.words[1] ?? '', reached: a.one('--reached'), returned: a.one('--returned'), pay: a.one('--pay'), why: a.one('--why') ?? '', needs: a.one('--needs') ?? '', choice: a.one('--choice') ?? null, tell: a.one('--tell') ?? '' }));
        out(`verdict for ${a.words[1]}`);
        return 0;
      }
      if (command === 'finding') {
        addFinding(folder, TrialFinding.parse({ text: a.words.slice(1).join(' '), kind: TrialKind.parse(a.one('--kind')), size: a.one('--size'), basis: a.one('--basis'), evidence: a.all('--evidence') }));
        out('found');
        return 0;
      }
      if (command === 'canary') {
        const found = a.one('--found');
        if ((a.one('--planted') ?? '').trim().length < 8 || (found !== 'yes' && found !== 'no')) throw new Error('sz-eyes trial canary <folder> --planted "<the fault put into one person\'s copy on purpose>" --found yes|no');
        setCanary(folder, a.one('--planted')!.trim(), found === 'yes');
        out(`planted fault: ${found === 'yes' ? 'reported' : 'not reported'}`);
        return 0;
      }
      if (command === 'ask') {
        if (a.words.slice(1).join(' ').trim().length < 8) throw new Error('sz-eyes trial ask <folder> "<a question only real people can answer>"');
        addAsk(folder, a.words.slice(1).join(' '));
        out('asked');
        return 0;
      }
    } catch (err) {
      // What a schema refuses is said in a line: which flag, and what it takes.
      const issues = (err as { issues?: { path: (string | number)[]; message: string }[] }).issues;
      throw new EyesError(Array.isArray(issues) ? `${issues.map((issue) => `${issue.path.join('.') || 'a value'}: ${issue.message}`).join('; ')} (sz-eyes help shows each flag and the words it takes)` : err instanceof Error ? err.message : String(err));
    }
  }
  if (area === 'worth') {
    const a = parse(rest, ['--against', '--concede', '--remove']);
    const project = resolve(a.one('--dir') ?? '.');
    const now = new Date().toISOString();
    const id = a.words[0] ?? '';
    try {
      if (command === 'show' || command === 'page') {
        if (!id) {
          out(command === 'show' ? renderCases(allCases(project)) : writeCasesPage(project));
          return 0;
        }
        const folder = caseFolder(project, id);
        const value = readCase(folder);
        out(command === 'show' ? renderCase(value, folder) : writeCasePage(folder));
        return command === 'page' && standingOf(value) === 'thin' ? 1 : 0;
      }
      if (!id) throw new Error('which case: give its id (sz-eyes worth show lists them)');
      if (command === 'new') {
        out(newCase(project, id, a.one('--service') ?? '', a.one('--seed') ?? '', now));
        return 0;
      }
      const folder = caseFolder(project, id);
      if (command === 'cite') {
        const line = a.words[1] === 'others' ? 'others' : LineId.parse(a.words[1]);
        const url = a.one('--url') ?? '';
        const quote = a.one('--quote') ?? '';
        const shows = a.one('--shows') ?? '';
        if (!url || !quote || shows.trim().length < 2) throw new Error('sz-eyes worth cite <id> <line> --url <a public page> --quote "<the words as they stand there>" --shows "<what they show>"');
        const count = readCase(folder).cites.length + 1;
        const found = await seeQuote(url, quote, { shot: join(folder, 'cites', `c${count}.png`) }).catch((err: unknown) => {
          if (err instanceof CiteError) throw new Error(err.message);
          throw err;
        });
        const made = addCite(folder, { line, url, quote, shows, against: a.has('--against'), by: (a.one('--by') as 'scout' | 'skeptic' | 'lead' | undefined) ?? 'scout' }, { seen: found.seen ? { ...found.seen, shot: found.seen.shot ? `cites/${baseName(found.seen.shot)}` : null } : null, why: found.why });
        out(made.seen ? `${made.id}: seen on ${made.host} (${made.seen.by}): ${made.seen.excerpt.slice(0, 200)}` : `${made.id}: NOT SEEN, so it counts for nothing: ${made.failed}`);
        return made.seen ? 0 : 1;
      }
      if (command === 'withdraw') {
        const cite = withdrawCite(folder, a.words[1] ?? '', a.one('--why') ?? '', now);
        out(`${cite.id}: taken back, it counts for nothing`);
        return 0;
      }
      if (command === 'other' && a.has('--remove')) {
        removeOther(folder, a.words[1] ?? '');
        out(`no longer instead: ${a.words[1]}`);
        return 0;
      }
      if (command === 'other') {
        setOther(folder, Other.parse({ id: a.words[1] ?? '', name: a.one('--name') ?? '', url: a.one('--url') ?? '', kind: a.one('--kind'), price: a.one('--price') ?? '', sign: a.one('--sign') ?? '', cites: a.all('--cite') }));
        out(`instead: ${a.words[1]}`);
        return 0;
      }
      if (command === 'line') {
        const line = LineId.parse(a.words[1]);
        const set = setLine(folder, line, { ...(a.one('--says') !== undefined ? { says: a.one('--says')! } : {}), ...(a.one('--status') ? { status: LineStatus.parse(a.one('--status')) } : {}), ...(a.one('--basis') ? { basis: Basis.parse(a.one('--basis')) } : {}), ...(a.one('--note') !== undefined ? { note: a.one('--note')! } : {}) }, now);
        out(`${line}: ${set.status}${set.basis ? ` (${set.basis})` : ''}`);
        return 0;
      }
      if (command === 'row') {
        const has = Object.fromEntries(a.all('--has').map((pair) => [pair.slice(0, pair.lastIndexOf('=')), pair.slice(pair.lastIndexOf('=') + 1)])) as Record<string, 'yes' | 'no' | '?'>;
        const stands = new Set(standing(project).stands.map((s) => s.key));
        const row = setRow(folder, { id: a.words[1] ?? '', ...(a.one('--where') ? { where: a.one('--where')! } : {}), ...(a.one('--need') ? { need: a.one('--need')! } : {}), ...(a.one('--kind') ? { kind: a.one('--kind') as 'stake' | 'edge' | 'more' } : {}), ...(a.all('--has').length > 0 ? { has } : {}), ...(a.all('--cite').length > 0 ? { cites: a.all('--cite') } : {}), ...(a.one('--ours') ? { ours: a.one('--ours') as 'have' } : {}), ...(a.one('--by') !== undefined ? { by: a.one('--by')! } : {}) }, (key) => stands.has(key));
        out(`row ${row.id}: ${row.kind}, ours ${row.ours}`);
        return 0;
      }
      if (command === 'object') {
        const n = addObjection(folder, Objection.parse({ about: a.one('--about'), text: a.words.slice(1).join(' '), weight: a.one('--weight'), cites: a.all('--cite') }));
        out(`objection ${n}`);
        return 0;
      }
      if (command === 'answer') {
        const n = Number(a.words[1]);
        const done = answerObjection(folder, n, a.has('--concede') ? null : a.words.slice(2).join(' '), now);
        out(done.conceded ? `objection ${n}: granted${done.weight === 'fatal' ? ' (fatal: what it is about is refuted)' : ''}` : `objection ${n}: answered`);
        return 0;
      }
      if (command === 'weigh') {
        const says = a.one('--supports');
        if (says !== 'yes' && says !== 'no') throw new Error('sz-eyes worth weigh <id> <cN> --supports yes|no --why "<what the words do or do not show about the line>"');
        const cite = weighCite(folder, a.words[1] ?? '', says === 'yes', a.one('--why') ?? '', now);
        out(`${cite.id}: ${says === 'yes' ? 'supports' : 'does not support'} ${cite.line}`);
        return 0;
      }
      if (command === 'ask') {
        if (a.words.slice(1).join(' ').trim().length < 8) throw new Error('sz-eyes worth ask <id> "<what only real people can answer>" [--test "<the cheapest way to ask>"] [--sample <how many> --go-at <percent> --no-at <percent>]');
        const number = (flag: string): number | undefined => {
          const value = a.one(flag);
          if (value === undefined) return undefined;
          if (!Number.isFinite(Number(value))) throw new Error(`${flag} takes a number`);
          return Number(value);
        };
        const n = addWorthAsk(folder, a.words.slice(1).join(' '), a.one('--test') ?? '', { ...(number('--sample') !== undefined ? { sample: number('--sample')! } : {}), ...(number('--go-at') !== undefined ? { goAt: number('--go-at')! } : {}), ...(number('--no-at') !== undefined ? { noAt: number('--no-at')! } : {}) });
        out(`question ${n}`);
        return 0;
      }
      if (command === 'heard') {
        const heard = hearAsk(folder, Number(a.words[1]), Number(a.one('--of')), Number(a.one('--did')), a.one('--note') ?? '', now);
        out(`${heard.did} of ${heard.of}: ${heard.reading}`);
        return 0;
      }
      if (command === 'call') {
        setCall(folder, { call: a.words[1] as 'go', why: a.one('--why') ?? '', at: now });
        out(`call: ${a.words[1]}`);
        return 0;
      }
      if (command === 'owner') {
        setOwner(folder, { call: a.one('--call') as 'build', said: a.one('--said') ?? '', at: now });
        out(`the owner: ${a.one('--call')}`);
        return 0;
      }
    } catch (err) {
      if (err instanceof SandboxError) throw err;
      const issues = (err as { issues?: { path: (string | number)[]; message: string }[] }).issues;
      throw new EyesError(Array.isArray(issues) ? `${issues.map((issue) => `${issue.path.join('.') || 'a value'}: ${issue.message}`).join('; ')} (sz-eyes help shows each flag and the words it takes)` : err instanceof Error ? err.message : String(err));
    }
  }
  if (area === 'dive') {
    const a = parse(rest, command === 'brief' ? ['--force'] : []);
    const project = resolve(a.one('--dir') ?? '.');
    const now = new Date().toISOString();
    const id = a.words[0] ?? '';
    try {
      if (command === 'show') {
        if (!id) {
          const blocked = outsideDivesRefused();
          out(`${renderDives(allDives(project), diveRoot(project).root)}${blocked ? `\n${blocked}` : ''}`);
          return 0;
        }
        const folder = diveFolder(project, id);
        out(renderDive(readDive(folder), folder));
        return 0;
      }
      if (!id) throw new Error('which dive: give its id (sz-eyes dive show lists them)');
      if (command === 'new') {
        const folder = newDive(project, id, DiveKind.parse(a.one('--kind')), a.one('--seed') ?? '', await heardFor(null, now), now);
        out(`${folder}\n${progressLine(readDive(folder))}`);
        return 0;
      }
      const folder = diveFolder(project, id);
      const value = readDive(folder);
      if (command === 'line') {
        const line = DiveLineId.parse(a.words[1]);
        const status = a.one('--status');
        const set = setDiveLine(folder, line, { ...(status ? { status: DiveLineStatus.parse(status) } : {}), ...(a.one('--says') !== undefined ? { says: a.one('--says')! } : {}), ...(a.one('--said') !== undefined ? { said: a.one('--said')! } : {}) }, await heardFor(value, now), now);
        out(`${line}: ${set.status}${set.accepted ? ' (the proposal, taken as it stood)' : ''}\n${progressLine(readDive(folder))}`);
        return 0;
      }
      if (command === 'direction') {
        const status = a.one('--status');
        const set = setDirection(folder, { id: a.words[1] ?? '', ...(a.one('--name') !== undefined ? { name: a.one('--name')! } : {}), ...(a.one('--what') !== undefined ? { what: a.one('--what')! } : {}), ...(status ? { status: status as 'taken' } : {}), ...(a.one('--said') !== undefined ? { said: a.one('--said')! } : {}), ...(a.one('--note') !== undefined ? { note: a.one('--note')! } : {}) }, await heardFor(value, now), now);
        out(`direction ${set.id}: ${set.status}`);
        return 0;
      }
      if (command === 'saw') {
        const url = a.one('--url') ?? null;
        const file = a.one('--file') ? resolve(a.one('--file')!) : null;
        const quote = a.one('--quote') ?? '';
        const shows = a.one('--shows') ?? '';
        if ((url === null) === (file === null) || quote.trim().length < 2 || shows.trim().length < 2) throw new Error('sz-eyes dive saw <id> (--url <a public page> | --file <a file the owner gave> [--page <n>]) --quote "<the words as they stand there>" --shows "<what they show>" [--line <line>]');
        const page = a.one('--page') !== undefined ? Number(a.one('--page')) : null;
        if (page !== null && !(Number.isInteger(page) && page > 0)) throw new Error('--page takes the number of a page');
        const found = url
          ? await seeQuote(url, quote).catch((err: unknown) => {
              if (err instanceof CiteError) throw new Error(err.message);
              throw err;
            })
          : seeInFile(file!, quote, page, now);
        const made = addSaw(folder, { line: a.one('--line') ? DiveLineId.parse(a.one('--line')) : null, url, file, page, quote, shows }, found);
        out(made.seen ? `${made.id}: seen: ${made.seen.excerpt.slice(0, 200)}` : `${made.id}: NOT SEEN: ${made.failed}`);
        return made.seen ? 0 : 1;
      }
      if (command === 'page') {
        out(ideaPage({ ...value, summary: a.one('--summary') ?? value.summary }, folder));
        return 0;
      }
      if (command === 'brief') {
        const file = a.one('--file');
        if (file === undefined && !a.has('--said') && !a.has('--force')) {
          const path = join(folder, BRIEF_FILE);
          if (existsSync(path)) process.stdout.write(readFileSync(path, 'utf8'));
          else out(`no brief for dive ${id}`);
        } else {
          if (!file) throw new Error('sz-eyes dive brief <id> --file <draft.md> --said "<their words>" [--force]');
          out(writeBrief(folder, readFileSync(resolve(file), 'utf8'), a.one('--said') ?? '', await heardFor(value, now), now, { force: a.has('--force') }));
        }
        return 0;
      }
      if (command === 'close') {
        out(closeDive(folder, a.one('--said') ?? '', a.one('--summary') ?? '', await heardFor(value, now), now));
        return 0;
      }
    } catch (err) {
      if (err instanceof SandboxError) throw err;
      const issues = (err as { issues?: { path: (string | number)[]; message: string }[] }).issues;
      throw new EyesError(Array.isArray(issues) ? `${issues.map((issue) => `${issue.path.join('.') || 'a value'}: ${issue.message}`).join('; ')} (sz-eyes help shows each flag and the words it takes)` : err instanceof Error ? err.message : String(err));
    }
  }
  if (area === 'refs') {
    const done = await refsCommand(command, parse(rest, ['--json'])).catch((err: unknown) => {
      throw err instanceof RefsError ? new EyesError(err.message) : err;
    });
    out(done.text);
    return done.code;
  }
  if (area === 'image') {
    const done = await imageCommand(command, parse(rest, ['--json', '--no-stock'])).catch((err: unknown) => {
      if (err instanceof ImageError) throw err.sandboxed ? new SandboxError(err.message) : new EyesError(err.message);
      throw err;
    });
    out(done.text);
    return done.code;
  }
  if (area === 'sandbox') {
    // Asked once, by whoever plans the work, as an ordinary command: is this session's command sandbox in the way.
    try {
      await closeBrowser(await openBrowser());
      out('open: a browser starts from here. This command did not run inside a command sandbox.');
    } catch (err) {
      if (!(err instanceof SandboxError)) throw err;
      out("sandboxed: this command ran inside the session's command sandbox, where no browser starts. Whoever works in this session runs what opens a browser, a desktop app, a simulator or Docker outside it from the first try (dangerouslyDisableSandbox: true on the Bash call).");
    }
    return 0;
  }
  if (area === 'game') {
    const a = parse(rest, ['--json']);
    if (command !== 'page' || a.words.length > 0) throw new EyesError('sz-eyes game page [--file <page.md>] [--dir <project>] [--json]: is the plan of a game whole');
    const file = a.one('--file') ? resolve(a.one('--file')!) : join(resolve(a.one('--dir') ?? '.'), GAME_PAGE);
    if (!existsSync(file)) throw new EyesError(`no page at ${file}: the plan of a game is written there first (design.md of the sz:game skill says what it holds)`);
    const page = readGamePage(readFileSync(file, 'utf8'));
    out(a.has('--json') ? JSON.stringify(page, null, 2) : renderGamePage(page, file));
    return page.whole ? 0 : 1;
  }
  if (area === 'film') {
    const a = parse(argv.slice(1), ['--json']);
    const given = a.words[0];
    if (!given || a.words.length > 1) throw new EyesError('sz-eyes film <steam:<app id>[#<n>] | https address | video file | folder of frames> [--at <seconds>]... [--frames <n>] [--every <n>] [--fps <n>] [--out <folder>] [--json]');
    const number = (flag: string): number | undefined => {
      const said = a.one(flag);
      if (said === undefined) return undefined;
      const value = Number(said);
      if (!Number.isFinite(value) || value <= 0) throw new EyesError(`${flag} takes a number above 0, and ${said} is not one`);
      return value;
    };
    const at = a.all('--at').map((said) => {
      const value = Number(said);
      if (!Number.isFinite(value) || value < 0) throw new EyesError(`--at takes seconds into the film (12.5), and ${said} is not that`);
      return value;
    });
    const browser = await openBrowser();
    try {
      const film = await readFilm(given, browser, { at, frames: number('--frames'), every: number('--every'), fps: number('--fps'), library: refsDir(), ...(a.one('--out') ? { out: resolve(a.one('--out')!) } : {}) }).catch((err: unknown) => {
        throw err instanceof FilmError ? new EyesError(err.message) : err;
      });
      out(a.has('--json') ? JSON.stringify({ ...film, timeline: undefined }, null, 2) : renderFilm(film));
      return 0;
    } finally {
      await closeBrowser(browser);
    }
  }
  if (area === 'evolve') {
    const a = parse(rest, ['--json']);
    const usage = 'sz-eyes evolve check [<record.md> | --file <record.md>] [--dir <project>] [--at <YYYY-MM-DD>] [--json]: is the record of an evolve whole';
    if (command !== 'check' || a.words.length > 1 || (a.words.length === 1 && a.one('--file'))) throw new EyesError(usage);
    const dir = resolve(a.one('--dir') ?? '.');
    const day = a.one('--at') ?? localDay(new Date().toISOString());
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new EyesError(`--at takes a day, YYYY-MM-DD, and ${day} is not one`);
    const given = a.words[0] ?? a.one('--file');
    let file: string | undefined;
    try {
      file = given ? resolve(given) : oneRecord(dir);
    } catch (err) {
      throw new EyesError(err instanceof Error ? err.message : String(err));
    }
    if (!file) throw new EyesError('no record under docs/decisions/: the record of an evolve is written there first (record.md of the sz:evolve skill holds its sections)');
    if (!existsSync(file)) throw new EyesError(`no record at ${file}`);
    const record = readRecord(readFileSync(file, 'utf8'), day, dir);
    out(a.has('--json') ? JSON.stringify(record, null, 2) : renderRecord(record, file));
    return record.whole ? 0 : 1;
  }
  if (area === 'room') {
    const a = parse(argv.slice(1), ['--json']);
    const room = diskRoom(resolve(a.one('--dir') ?? '.'));
    out(a.has('--json') ? JSON.stringify(room) : roomText(room));
    return 0;
  }
  if (area === 'port') {
    out(String(await freePort()));
    return 0;
  }
  if (area === 'copy') {
    const a = parse(argv.slice(1), ['--end']);
    const folder = a.words[0];
    if (!folder || a.words.length > 1) throw new EyesError('sz-eyes copy <folder> [--at <commit>] [--with <path>]... [--dir <project>], or sz-eyes copy <folder> --end: one folder, outside the project');
    if (a.has('--end')) {
      const tool = findTool('supabase');
      const ended = await endCopy(folder, {
        of: (copy) => stacksOf(copy),
        stop: async (id, cwd) => {
          if (!tool) return false;
          let said = '';
          const code = await supabaseCommand(['stop', '--stack-id', id, '--output-format', 'json'], { tool, env: process.env, cwd, store: ownersVault(), capture: true, out: (text) => void (said += text), err: (text) => void process.stderr.write(text) });
          process.stderr.write(said);
          return code === 0 && saysDown(said, id);
        },
      });
      out(`ended: ${ended.folder} (${ended.stacks === 0 ? '' : ended.stacks === 1 ? 'its stack is down, ' : `its ${ended.stacks} stacks are down, `}the folder removed). What you started there yourself (a server, a packager) is ended by its process id`);
      return 0;
    }
    const project = resolve(a.one('--dir') ?? '.');
    out(copyText(makeCopy(project, folder, { at: a.one('--at'), with: a.all('--with') }), project));
    return 0;
  }
  if (area === 'backlog') {
    const a = parse(command === 'add' || command === 'done' ? rest : argv.slice(1), []);
    const project = resolve(a.one('--dir') ?? '.');
    if (command === 'add' || command === 'done') refuseInCopy(project, argv);
    if (command === 'done') {
      try {
        out(`ticked: ${doneInBacklog(project, a.words.join(' '), a.one('--by') ?? '')}`);
      } catch (err) {
        throw new EyesError(`${(err as Error).message}\nsz-eyes backlog done "<some words of the line>" --by "<the contract or commit that ended it>"`);
      }
      return 0;
    }
    if (command === 'add') {
      const text = a.words.join(' ').trim();
      if (text === '') throw new EyesError('sz-eyes backlog add "<one line>" [--from "<where it came from>"]');
      out(addToBacklog(project, [{ text, from: a.one('--from') ?? '' }]) > 0 ? `added to ${BACKLOG_FILE}` : 'already there');
      return 0;
    }
    const open = openBacklog(project);
    out(open.length === 0 ? 'nothing is written down as left to do' : `${open.length} open in ${BACKLOG_FILE}:\n${open.map((line, i) => `  ${i + 1}. ${line}`).join('\n')}`);
    return 0;
  }
  if (area === 'contract' || area === 'evidence') {
    const a = parse(area === 'evidence' ? [command ?? '', ...rest] : rest, area === 'evidence' ? ['--dry-run'] : ['--no-commit']);
    const project = resolve(a.one('--dir') ?? '.');
    // `sz-eyes evidence prune <id>`: the one word after `evidence` that is not a contract's id.
    const pruning = area === 'evidence' && a.words[0] === 'prune';
    if (area === 'contract' && command === 'status') {
      const open = openContracts(project).map(({ contract }) => ({ contract, owes: [...owed(contract), ...alsoOwed(project, contract)] })).filter((c) => c.owes.length > 0);
      const problem = ledgerProblem(project);
      if (problem) out(problem);
      if (open.length === 0) {
        if (!problem) out('nothing is owed: every open contract is frozen and has no claim left unshown or shown false');
        return problem ? 1 : 0;
      }
      for (const { contract, owes } of open) out(`contract ${contract.id} (lane ${contract.lane}) still owes:\n${owes.map((line) => `  - ${line}`).join('\n')}`);
      return 1;
    }
    if (area === 'contract' && command === 'built' && a.words.length === 0) {
      // What stands and is not closed yet: a session waits on this to show the owner the product while it is verified.
      const waiting = openContracts(project).filter(({ contract }) => contract.built !== null);
      if (waiting.length === 0) {
        out('nothing is built and waiting to be closed (a builder says so with: sz-eyes contract built <id> --launch "<the command that starts it, and where it is seen>")');
        return 1;
      }
      for (const { contract } of waiting) out(`${contract.id}\t${contract.built!.launch}`);
      return 0;
    }
    // Nothing is recorded in a copy, and everything below that changes a contract or its evidence is a record: a
    // verdict, a close (the owner's `--accepted` too: their words are kept in the project), a notice, a correction,
    // a dispute, a freeze, the page. What only reads stays open there: the two lists above, show, frozen, carried
    // (which says for itself that it reads the project's commits), and what a prune would remove.
    if (area === 'contract' ? !['show', 'frozen', 'carried'].includes(command ?? '') : !(pruning && a.has('--dry-run'))) refuseInCopy(project, argv);
    const id = pruning ? a.words[1] : a.words[0];
    if (!id) throw new EyesError('which contract: give its id');
    const file = contractFile(project, id);
    // A stopped run keeps its hold; anyone can read what it owes and the owner can still judge the drawing. Their
    // word to close a contract as it is passes it as well, once the run has stopped: it is theirs to say, as the
    // verdict on a drawing is, and a run that stopped on a claim still false is where they say it. While the run
    // works, it waits like everything else.
    const ownersClose = area === 'contract' && command === 'close' && (a.one('--accepted') ?? '').trim() !== '' && Boolean(readBuildRun(project)?.stoppedAt) && needsOwnersWord(file);
    if (area === 'evidence' || !(['show', 'frozen', 'carried', 'judged', 'status'].includes(command ?? '') || ownersClose)) needNoBuildRun(project);
    if (area === 'contract' && command === 'new') {
      if (existsSync(file)) throw new EyesError(`${file} is already there`);
      const claims = a.all('--claim').map((text) => {
        const [claimId = '', says = '', how = ''] = text.split('|').map((part) => part.trim());
        const at = how.indexOf(':');
        return { id: claimId, says, shownBy: ShownBy.parse({ kind: how.slice(0, at), ref: how.slice(at + 1).trim() }) };
      });
      const supersedes = a.all('--supersedes').map((text) => {
        const bar = text.indexOf('|');
        return supersedeOf(project, bar < 0 ? text : text.slice(0, bar), bar < 0 ? '' : text.slice(bar + 1));
      });
      const contract = Contract.parse({ id, request: a.one('--request') ?? '', lane: Lane.parse(a.one('--lane') ?? 'M'), targets: a.all('--target'), claims, notDoing: a.all('--not'), risks: a.all('--risk'), supersedes, createdAt: new Date().toISOString() });
      writeContract(file, contract);
      out(`${file}\n\n${renderContract(contract)}`);
      return 0;
    }
    const contract = readContract(file);
    if (pruning) {
      const why = keepsAll(contract);
      if (why) {
        out(`${id}: nothing removed, because ${why}: its evidence is what the work goes on from.`);
        return 0;
      }
      out(prunedText(contract, pruneEvidence(project, contract, { dry: a.has('--dry-run') }), a.has('--dry-run')));
      return 0;
    }
    if (area === 'evidence') {
      const folder = evidenceFolder(project, id);
      mkdirSync(folder, { recursive: true });
      out(writeEvidencePage(contract, folder, join(folder, 'report.html'), { kept: keptFor(project, contract), ...(a.one('--summary') ? { summary: a.one('--summary')! } : {}), ...(a.one('--took') ? { took: a.one('--took')! } : {}) }));
      return 0;
    }
    if (command === 'show') {
      const changed = contract.closedAt === null ? changedSinceFrozen(project, contract) : [];
      out(`${renderContract(contract)}${changed.length > 0 ? `\n얼린 뒤 바뀐 파일 (중재자의 수정 기록 없음): ${changed.join(', ')}\n` : ''}`);
      return 0;
    }
    if (command === 'frozen') {
      // Whether the checks a contract froze are still as they were: asked by whoever verifies, in one command.
      if (contract.frozenAt === null) throw new EyesError(`${id} is not frozen yet`);
      const now = fingerprints(project, contract.frozen);
      const changed = contract.frozen.filter((path) => contract.frozenPrints[path] !== undefined && contract.frozenPrints[path] !== now[path]);
      out(contract.frozen.length === 0 ? `${id} froze no file` : `${id} froze ${contract.frozen.length} file(s) at ${contract.frozenAt}:\n${contract.frozen.map((path) => `  ${changed.includes(path) ? 'CHANGED  ' : contract.frozenPrints[path] === undefined ? 'unstamped' : 'as frozen'} ${path}${contract.amendments.some((amend) => amend.file === path) ? ' (corrected by the arbiter since, and stamped again)' : ''}`).join('\n')}`);
      return changed.length > 0 ? 1 : 0;
    }
    if (command === 'carried') {
      // Whether a look after a fix may leave a claim's verdict as it stands, asked of what can answer: the contract
      // (is there a verdict, on which commit, was the claim shown false before, was its check corrected since) and
      // the commits (did its own check change since that commit). The commit compared from is the one on the
      // verdict, never one whoever asks names: from a later one, the change that reached the claim is not in the
      // diff. It refuses only what is shown to need a run. Whether what changed is the claim's screen, its rule or
      // a file everything leans on stays with whoever looks, so an answer of 0 is not leave to carry.
      // (2026-11-27, a mock run: a look returned a claim under "carried" with a range that named no commit, after
      // an arbiter had corrected its check, and nothing could say otherwise.)
      const claimId = a.words[1];
      if (!claimId) throw new EyesError('sz-eyes contract carried <id> <claim> [--dir <project>]: whether anything since the claim\'s verdict reached its own check');
      const copied = copyOf(project);
      if (copied !== null) throw new EyesError(`${project} is a copy, and what changed since a verdict is read from the project's commits: sz-eyes contract carried ${shellWord(id)} ${shellWord(claimId)} --dir ${copied === '' ? "<the project's folder>" : shellWord(copied)}`);
      // Asked by a verifier that may write nothing of the repository: git takes no lock for this, and a path is a path.
      const git = (...args: string[]): { code: number | null; out: string } => {
        const ran = spawnSync('git', ['-C', project, ...args], { encoding: 'utf8', env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_LITERAL_PATHSPECS: '1' } });
        return { code: ran.status, out: `${ran.stdout ?? ''}`.trim() };
      };
      if (git('rev-parse', '--git-dir').code !== 0) throw new EyesError(`${project} is not a git repository: nothing says what changed since a verdict, so every claim is run`);
      const claim = contract.claims.find((c) => c.id === claimId);
      if (!claim) throw new EyesError(`contract ${id} has no claim "${claimId}". Its claims: ${contract.claims.map((c) => c.id).join(', ')}`);
      const key = `${id}/${claim.id}`;
      if (claim.status !== 'proven') throw new EyesError(`${key} is ${claim.status}: there is no verdict for a change to leave alone. It is run`);
      if (claim.refutedCount > 0) throw new EyesError(`${key} was shown false ${claim.refutedCount === 1 ? 'once' : `${claim.refutedCount} times`} before: a claim shown false before is always run`);
      if (claim.commit === null || claim.commit === '') throw new EyesError(`${key} has no commit on its verdict: nothing says what changed since it was looked at. It is run`);
      const base = git('rev-parse', '--verify', '--quiet', `${claim.commit}^{commit}`);
      if (base.code !== 0 || base.out === '' || git('merge-base', '--is-ancestor', base.out, 'HEAD').code !== 0)
        throw new EyesError(`the verdict of ${key} was given at ${claim.commit.slice(0, 7)}, which is not a commit behind this folder's HEAD (another branch, or a history written again): no diff from it is the work since. It is run`);
      const short = base.out.slice(0, 7);
      const files = checksOf(project, contract, claim);
      const own = (path: string): boolean => isCheckOf(claim, files, path);
      const corrected = correctedSince(amendmentsOf(project), claim, files);
      if (corrected.length > 0)
        throw new EyesError(`the check of ${key} was corrected after its verdict: ${corrected.map((amend) => `${amend.file} (${amend.commit ? `committed in ${amend.commit}` : amend.commit === null ? 'not committed' : 'no commit recorded'}: ${amend.why.slice(0, 160)})`).join('; ')}. Nobody who verifies has run it as corrected: it is run, and its verdict recorded again`);
      const bent = changedSinceFrozen(project, contract).filter(own);
      if (bent.length > 0) throw new EyesError(`the check of ${key} is not as its contract holds it: ${bent.join(', ')} changed and no correction is recorded (sz-eyes contract frozen ${id}). It is run, and the change is the arbiter's to look at`);
      // Names as they are (a name that is not ASCII is not escaped), a renamed file under its old name and its new.
      const names = (...args: string[]): string[] => git('-c', 'core.quotepath=off', ...args).out.split('\n').filter(Boolean);
      // Everything that differs between the verdict's commit and the folder as it is now, so that a change not
      // committed yet is seen as well; each asked whether the claim's check names it.
      const reached = names('diff', '--name-only', '--no-renames', base.out).filter(own);
      if (reached.length > 0) throw new EyesError(`the check of ${key} changed since its verdict at ${short}: ${reached.join(', ')}. It is run`);
      const head = git('rev-parse', '--short=7', 'HEAD').out;
      // The ledger's own files (every verdict changes one) and what is kept as evidence are nobody's check and
      // nobody's screen: counted, not listed.
      const ledger = (file: string): boolean => file.startsWith(`${EVIDENCE_DIR}/`) || file.startsWith(`${CONTRACTS_DIR}/`) || file === STANDING_FILE || file === BACKLOG_FILE;
      const all = names('diff', '--name-only', '--no-renames', `${base.out}..HEAD`);
      const kept = all.filter(ledger);
      const changed = all.filter((file) => !ledger(file));
      // What is changed in the folder and in no commit yet (a fix whoever leads has not committed) is a change all the same.
      const loose = [...new Set([...names('diff', '--name-only', '--no-renames', 'HEAD'), ...names('ls-files', '--others', '--exclude-standard')])].filter((file) => !ledger(file));
      const listed = (some: string[], most: number): string => `${some.slice(0, most).join(', ')}${some.length > most ? `, and ${some.length - most} more` : ''}`;
      // A frozen file no claim names is a helper the checks share (one such was corrected eight times in one product).
      const checks = contract.claims.map((c) => ({ c, files: checksOf(project, contract, c) }));
      const helpers = [...new Set([...changed, ...loose])].filter((file) => contract.frozen.some((path) => samePlace(plainPath(path), file)) && !checks.some(({ c, files }) => isCheckOf(c, files, file)));
      const untracked = files.filter((file) => git('ls-files', '--error-unmatch', '--', file).code !== 0);
      out(
        [
          files.length > 0
            ? `not refused: nothing ${key} is shown by (${files.join(', ')}) has changed since its verdict at ${short}`
            : `not refused: ${key} is shown by ${claim.shownBy.kind} (${claim.shownBy.ref}), which names no file of this repository to compare`,
          `changed in ${short}..${head}: ${changed.length === 0 ? '(nothing)' : `${listed(changed, 60)}${changed.length > 60 ? ` (git diff --name-only ${short}..${head})` : ''}`}${kept.length > 0 ? ` (and ${kept.length} file(s) of the ledger and its evidence)` : ''}`,
          ...(loose.length > 0 ? [`changed in the folder and in no commit yet: ${listed(loose, 30)}`] : []),
          ...(helpers.length > 0 ? [`held by this contract and named by no claim, so a helper its checks may share: ${helpers.join(', ')}. A claim whose check uses it is run`] : []),
          ...(untracked.length > 0 ? [`not under git, so compared with nothing: ${untracked.join(', ')}`] : []),
          `Whether any of that is its screen, its rule, its figure, or a file every claim leans on is yours to read: where it is, or where you cannot tell, run it. Left alone, it goes under "carried" with ${short}..${head} and what the diff named.`,
        ].join('\n'),
      );
      return 0;
    }
    // The commands below change the contract. Each does its checks inside `updateContract`, on the contract as it
    // is read there under its lock, and prints from what was written: what `contract` above holds may be older.
    if (command === 'built') {
      const launch = (a.one('--launch') ?? '').trim();
      if (launch === '') throw new EyesError('sz-eyes contract built <id> --launch "<the command that starts it, and where it is seen>": said by whoever built it, once the product has run in front of them');
      const head = spawnSync('git', ['-C', project, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
      updateContract(file, (contract) => {
        if (contract.frozenAt === null) throw new EyesError(`${id} is not frozen yet: what is built is built against a contract that no longer moves`);
        if (contract.closedAt !== null) throw new EyesError(`${id} is closed`);
        return { ...contract, built: { at: new Date().toISOString(), launch, commit: head.status === 0 ? head.stdout.trim() : null } };
      });
      out(`built: ${id}. It can be shown to the owner from now on, while it is verified: ${launch}`);
      return 0;
    }
    if (command === 'freeze') {
      // A word it does not know is not passed over: the files would be left out and the contract frozen without them.
      const stray = [...a.words.slice(1), ...[...a.flags.keys()].filter((flag) => flag !== '--frozen' && flag !== '--dir')];
      if (stray.length > 0) throw new EyesError(`not understood: ${stray.map((word) => `"${word}"`).join(', ')}. sz-eyes contract freeze <id> [--frozen <path>]...: each file is its own \`--frozen <path>\` (a list in one variable is split by bash and not by zsh)`);
      const frozen = updateContract(file, (contract) => {
        if (contract.frozenAt !== null) throw new EyesError(`${id} was frozen at ${contract.frozenAt}`);
        const frozen = [...new Set([...contract.frozen, ...a.all('--frozen')])];
        const missing = frozen.filter((path) => !existsSync(join(project, path)));
        if (missing.length > 0) throw new EyesError(`not there to freeze: ${missing.join(', ')}. Paths are relative to the project; write the flow or test first.`);
        return { ...contract, frozen, frozenPrints: fingerprints(project, frozen), frozenAt: new Date().toISOString() };
      });
      out(`frozen: ${id}. Whoever builds it does not edit ${file}${frozen.frozen.length > 0 ? ' or the files it names' : ''}.`);
      return 0;
    }
    if (command === 'dispute') {
      // A claim found false whose own words are what is wrong. Its words stay as they were agreed; it is set
      // aside for the owner with the ruling, and it no longer stops the work from being closed.
      const claimId = a.words[1];
      const saved = updateContract(file, (contract) => {
        if (contract.frozenAt === null || contract.closedAt !== null) throw new EyesError(`a dispute is recorded on a contract that is frozen and open; ${id} is ${contract.closedAt !== null ? 'closed' : 'not frozen yet'}`);
        const claim = contract.claims.find((c) => c.id === claimId);
        if (!claim) throw new EyesError(`contract ${id} has no claim "${claimId ?? ''}". Its claims: ${contract.claims.map((c) => c.id).join(', ')}`);
        if (claim.status !== 'refuted') throw new EyesError(`${id}/${claim.id} is ${claim.status}: a dispute is about a claim that was looked at and found false. Have it verified first.`);
        const ruling = (a.one('--ruling') ?? '').replace(/\s+/g, ' ').trim();
        if (ruling.length < 30) throw new EyesError('sz-eyes contract dispute <id> <claim-id> --ruling "<what the claim says, what is so, and where that is read (the address, the sentence)>" [--evidence <file>]...');
        const folder = evidenceFolder(project, id);
        const shown = a.all('--evidence').map((path) => evidencePath(project, id, path));
        for (const path of shown) if (!existsSync(join(folder, path))) throw new EyesError(`${join(folder, path)}: no such file. Evidence is a file under ${folder}, named from there`);
        return withClaim(contract, claim.id, (c) => ({ ...c, status: 'disputed', note: `약속의 문구가 사실과 다름: ${ruling}`, evidence: [...new Set([...c.evidence, ...shown])], at: new Date().toISOString() }));
      });
      const claim = saved.claims.find((c) => c.id === claimId)!;
      out(`${id}/${claim.id}: disputed. Its words are unchanged and it does not stand; it waits for the owner (sz-eyes contract judged ${id} ${claim.id} --verdict yes|no --said "<their words>": yes = the claim was wrong, no = the product must do what it says).`);
      return 0;
    }
    if (command === 'add-check') {
      // A contract frozen with its claims and without their checks: the check for a claim is written by whoever
      // verifies it, on the product as it stands, and from then on it is held like any other frozen file. Files
      // are only ever added here; what is frozen is not taken off or replaced.
      let added: string[] = [];
      const saved = updateContract(file, (contract) => {
        if (contract.frozenAt === null) throw new EyesError(`${id} is not frozen yet: freeze it first (its claims are what is agreed), then add the checks as they are written`);
        added = a.all('--frozen').filter((path) => !contract.frozen.includes(path));
        if (added.length === 0) throw new EyesError('sz-eyes contract add-check <id> --frozen <flow or test file>... (a file the contract does not hold yet)');
        const missing = added.filter((path) => !existsSync(join(project, path)));
        if (missing.length > 0) throw new EyesError(`not there to hold: ${missing.join(', ')}. Paths are relative to the project; write the flow or test first.`);
        return { ...contract, frozen: [...contract.frozen, ...added], frozenPrints: { ...contract.frozenPrints, ...fingerprints(project, added) } };
      });
      out(`held: ${added.join(', ')} (contract ${id} now holds ${saved.frozen.length} file(s))`);
      return 0;
    }
    if (command === 'claim') {
      // A closed contract is the record of what was shown then. What is found of it later is a look at a
      // standing claim, written where it cannot quietly take a promise off the list.
      const claimId = a.words[1];
      let before = 0;
      const saved = updateContract(file, (contract) => {
        if (contract.closedAt !== null) throw new EyesError(`contract ${id} is closed: its verdicts are the record of what was shown then. What is found now is recorded with \`sz-eyes standing record ${id}/<claim> --status holds|broken|unchecked\`; the owner's own verdict on a claim left for them, with \`sz-eyes contract judged ${id} <claim> --verdict yes|no --said "<their words>"\`.`);
        const claim = contract.claims.find((c) => c.id === claimId);
        if (!claim) throw new EyesError(`contract ${id} has no claim "${claimId ?? ''}". Its claims: ${contract.claims.map((c) => c.id).join(', ')}`);
        const status = ClaimStatus.parse(a.one('--status'));
        before = claim.refutedCount;
        // The commit the product was at when it was looked at: a look after a fix compares it with HEAD and does
        // not run a claim the change did not reach. It is the project's HEAD unless whoever looked says otherwise
        // (--at): a verdict shown on a copy made before a later commit is about the copy's commit, and recorded
        // as HEAD it would hide that commit from the next comparison. (2026-11-26: verifiers looked at copies while
        // the session went on committing fixes beside them.)
        const given = a.one('--at');
        const rev = spawnSync('git', ['-C', project, 'rev-parse', '--verify', '--quiet', `${given ?? 'HEAD'}^{commit}`], { encoding: 'utf8' });
        if (given !== undefined && rev.status !== 0) throw new EyesError(`--at ${given}: no such commit in ${project}. It is the commit the product was at when you looked: the first line sz-eyes copy printed names it.`);
        const seenAt = rev.status === 0 && `${rev.stdout ?? ''}`.trim() !== '' ? `${rev.stdout}`.trim() : null;
        // Set aside for the owner, a claim is nobody else's to call proven: a ruling that set it aside and then
        // gave it back would leave it standing while the owner is told it waits for them.
        if (claim.status === 'disputed' && status === 'proven') throw new EyesError(`${id}/${claim.id} is set aside for the owner (its own words were ruled wrong): nobody else records it proven. Their verdict settles it: sz-eyes contract judged ${id} ${claim.id} --verdict yes|no --said "<their words>".`);
        const folder = evidenceFolder(project, id);
        const shown = a.all('--evidence').map((path) => evidencePath(project, id, path));
        for (const path of shown) if (!existsSync(join(folder, path))) throw new EyesError(`${join(folder, path)}: no such file. Evidence is a file under ${folder}, named from there (look/home.png)`);
        // A claim is not called proven on someone's word: there is something to look at, or a command that said so.
        if (status === 'proven' && shown.length === 0 && !a.one('--note')) throw new EyesError('a claim is proven by something that shows it: give --evidence (a picture, a film, a log under the evidence folder) or a --note that says what was run and what it said');
        return withClaim(contract, claim.id, (c) => ({ ...c, status, evidence: [...new Set([...c.evidence, ...shown])], note: a.one('--note') ?? c.note, at: new Date().toISOString(), commit: seenAt, refutedCount: c.refutedCount + (status === 'refuted' && !(c.status === 'refuted' && c.commit !== null && c.commit === seenAt) ? 1 : 0) }));
      });
      // Looks are counted, not commands: a claim already recorded false at this commit and recorded false again
      // (a better note, a picture added) is the same look. (2026-11-26: one claim was recorded false nineteen
      // times over about ten looks.) Where the project is no repository every record counts.
      const after = saved.claims.find((c) => c.id === claimId)!;
      out(`${claimId}: ${after.status}${after.status === 'refuted' && after.refutedCount > 1 ? ` (${after.refutedCount}번 반증됨)` : ''}`);
      // The workflow stops a claim at two fixes. A session that starts its own looks has no such stop unless it
      // keeps one, so the third look that shows a claim false says so to whoever records it, once. (2026-11-26: a
      // session that started every look itself went on mending one claim through about ten looks, two hours.)
      if (after.status === 'refuted' && after.refutedCount === 3 && before === 2)
        out(`shown false three times. Say so in what you return: a claim shown false a third time is not handed to another fix without the owner. Whoever leads the work puts it to them once, with what each look found and what each fix changed, and the three ways on: mend it again, have its own words ruled wrong where that is what they are (sz:arbiter, sz-eyes contract dispute), or close it as it is on their own words (sz-eyes contract close ${id} --accepted "<their words>"), written down as a known limit. They choose.`);
      return 0;
    }
    if (command === 'judged') {
      // What only the owner can say is said by the owner, usually after the work is closed and in a few words.
      // Their words are the evidence. Nobody else's verdict is taken this way: a claim a machine can show is shown.
      const claimId = a.words[1];
      const verdict = a.one('--verdict');
      const said = (a.one('--said') ?? '').replace(/\s+/g, ' ').trim();
      const at = new Date();
      const day = localDay(at.toISOString());
      // Whether the claim was disputed when it was judged, as the contract was read under its lock.
      const was = { disputed: false };
      const saved = updateContract(file, (contract) => {
        const claim = contract.claims.find((c) => c.id === claimId);
        if (!claim) throw new EyesError(`contract ${id} has no claim "${claimId ?? ''}". Its claims: ${contract.claims.map((c) => c.id).join(', ')}`);
        const disputed = claim.status === 'disputed';
        if (claim.shownBy.kind !== 'owner' && !disputed) throw new EyesError(`${id}/${claim.id} is shown by ${claim.shownBy.kind}, not left for the owner to judge: it is shown by running it (${claim.shownBy.ref})`);
        if (contract.frozenAt === null) throw new EyesError(`contract ${id} is not agreed yet (not frozen): there is nothing built to judge`);
        if ((verdict !== 'yes' && verdict !== 'no') || said === '') throw new EyesError('sz-eyes contract judged <id> <claim-id> --verdict yes|no --said "<the owner\'s words, as they said them>"');
        if (contract.closedAt !== null) needLedger(project);
        was.disputed = disputed;
        // Disputed, yes: the claim's words were wrong; it is retired as it stands, with their word on it. No: the
        // product is to do what the claim says, so it is false again and goes to the list of what is left.
        return withClaim(contract, claim.id, (c) =>
          disputed
            ? { ...c, status: verdict === 'yes' ? 'disputed' : 'refuted', note: `${c.note} / 주인이 정함 (${day}): "${said}"`, at: at.toISOString() }
            : { ...c, status: verdict === 'yes' ? 'proven' : 'refuted', note: `주인이 봄 (${day}): "${said}"`, at: at.toISOString() },
        );
      });
      const claim = saved.claims.find((c) => c.id === claimId)!;
      const key = `${id}/${claim.id}`;
      if (was.disputed) {
        const done: string[] = [];
        try {
          doneInBacklog(project, `주인이 정할 것: ${claim.says.replace(/\s+/g, ' ').trim()}`, `주인의 판단 ${day}: "${said}"`);
          done.push(`its line in ${BACKLOG_FILE} is ticked`);
        } catch {
          // No line yet (the contract is still open), or the owner edited it by hand.
        }
        if (verdict === 'no' && addToBacklog(project, [{ text: `주인이 약속대로 하라고 함: ${claim.says}: "${said}"`, from: `계약 ${id}` }]) > 0) done.push(`what they said is written to ${BACKLOG_FILE}`);
        out(`${key}: ${verdict === 'yes' ? 'the owner agrees the claim was wrong; it is retired' : 'the owner wants it as written; it is false again and the product has to change'}${done.length > 0 ? ` (${done.join('; ')})` : ''}`);
        return 0;
      }
      const did: string[] = [];
      if (saved.closedAt !== null) {
        // Closing wrote a line for it in the list of what is left; their verdict ends that line.
        try {
          doneInBacklog(project, `주인이 볼 것: ${claim.says.replace(/\s+/g, ' ').trim()}`, `주인의 판단 ${day}: "${said}"`);
          did.push(`its line in ${BACKLOG_FILE} is ticked`);
        } catch {
          // The owner may have edited or removed the line by hand: the contract is the record.
        }
        if (verdict === 'yes') {
          recordShown(project, key, { status: 'holds', note: `주인이 봄: "${said}"`, during: null, at: at.toISOString() });
          did.push('it stands from here');
        } else if (addToBacklog(project, [{ text: `주인이 보고 아니라고 함: ${claim.says}: "${said}"`, from: `계약 ${id}` }]) > 0) did.push(`what they said is written to ${BACKLOG_FILE}`);
      }
      out(`${key}: ${verdict === 'yes' ? 'proven' : 'refuted'} by the owner${did.length > 0 ? ` (${did.join('; ')})` : ''}`);
      return 0;
    }
    if (command === 'amend') {
      const target = a.one('--file');
      const why = a.one('--why') ?? '';
      if (!target || why.trim().length < 12) throw new EyesError('sz-eyes contract amend <id> --file <a frozen file> --why "<what was wrong about how it checked, and what was changed>" [--no-commit]');
      const at = new Date().toISOString();
      updateContract(file, (contract) => {
        if (!contract.frozen.includes(target)) throw new EyesError(`${target} is not a file contract ${id} froze. Frozen: ${contract.frozen.join(', ') || '(none)'}`);
        // The file as the arbiter left it is what the contract is now proven against.
        return { ...contract, frozenPrints: { ...contract.frozenPrints, [target]: fingerprint(project, target) }, amendments: [...contract.amendments, { file: target, why: why.trim(), at }] };
      });
      // The record is written first and the commit stamped on it after: a commit that fails leaves the correction
      // recorded and its absence said out loud, never a record that says it is in a commit. A worker of a build
      // run (Codex) cannot write the repository from the ledger: its runner has what a worker leaves committed.
      const run = readBuildRun(project);
      const ofRun = Boolean(run && !run.stoppedAt);
      const kept = a.has('--no-commit')
        ? { commit: null, failed: false, said: 'not committed (--no-commit): whoever commits this work commits it' }
        : ofRun
          ? { commit: null, failed: false, said: 'left for the build run to commit: its runner has what a worker leaves committed before the next one starts' }
          : commitFrozenCheck(project, id, target, file);
      // Left to a run, nothing is said of a commit (it comes); otherwise the record says which commit, or that there is none.
      // The fingerprint is taken again after the commit: a product's own commit hook may have rewritten the check
      // (a formatter), and what the contract holds is the file as it now is.
      if (!ofRun || a.has('--no-commit')) updateContract(file, (contract) => ({ ...contract, frozenPrints: { ...contract.frozenPrints, [target]: fingerprint(project, target) }, amendments: contract.amendments.map((amend) => (amend.file === target && amend.at === at ? { ...amend, commit: kept.commit } : amend)) }));
      // The record now names the commit that carries the correction, and that is committed too, by itself: history
      // and the folder then say the same, and nothing is left modified. Not where nothing was committed (a run's
      // to commit, --no-commit, a commit that failed, a file git keeps out): the record there says so, in the folder.
      const stamped = !ofRun && !a.has('--no-commit') && kept.commit !== null ? commitRecordOfCorrection(project, id, target, relative(project, file), kept.commit) : { commit: null, failed: false, said: '' };
      out(`amended: ${target}. ${kept.said}${stamped.commit !== null ? `, and the record that names that commit in ${stamped.commit}` : ''}`);
      if (stamped.failed) {
        process.stderr.write(`sz-eyes contract amend: the corrected check is committed (${kept.commit}), and the commit of the record that names it did not happen: ${stamped.said}. The record is left modified in the folder. Settle what stopped it and commit that one path yourself, and nothing else (git commit -m "Contract ${id}: the commit of the correction in ${target} is ${kept.commit}" -- ${relative(project, file)}).\n`);
        return 1;
      }
      if (kept.failed) {
        process.stderr.write(`sz-eyes contract amend: the correction is recorded and is NOT committed: ${kept.said}. Settle what stopped it and commit those two paths yourself, and nothing else (git commit -- ${target} ${relative(project, file)}). Until then the corrected check is in the project's folder only: a copy has it while this contract is open, and nothing else does.\n`);
        return 1;
      }
      return 0;
    }
    if (command === 'supersede') {
      const saved = updateContract(file, (contract) => {
        if (contract.closedAt !== null) throw new EyesError(`${id} is closed: a closed contract replaces nothing more`);
        const replaced = supersedeOf(project, a.words[1] ?? '', a.one('--why') ?? '');
        if (replaced.contract === id) throw new EyesError('a contract does not replace its own claim');
        return { ...contract, supersedes: [...contract.supersedes, replaced] };
      });
      const replaced = saved.supersedes.at(-1)!;
      out(`${replaced.contract}/${replaced.claim} no longer stands: replaced by ${id}`);
      return 0;
    }
    if (command === 'notice') {
      const text = a.words.slice(1).join(' ').trim();
      if (text === '') throw new EyesError('sz-eyes contract notice <id> "<what was noticed>" [--evidence <file>]');
      const folder = evidenceFolder(project, id);
      const shown = a.all('--evidence').map((path) => evidencePath(project, id, path));
      for (const path of shown) if (!existsSync(join(folder, path))) throw new EyesError(`${join(folder, path)}: no such file. Evidence is a file under ${folder}, named from there (look/home.png)`);
      updateContract(file, (contract) => ({ ...contract, noticed: [...contract.noticed, { text, evidence: shown }] }));
      out('noted');
      return 0;
    }
    if (command === 'close') {
      const accepted = (a.one('--accepted') ?? '').trim();
      // The record of what stands is stamped inside the contract's lock (the contract's, then the record's,
      // never the other way round), so that nobody comes between "closed" and "its promises start to stand".
      const closed = updateContract(file, (contract) => {
        if (contract.closedAt !== null) throw new EyesError(`contract ${id} was closed at ${contract.closedAt}`);
        needLedger(project);
        const owes = owed(contract);
        // A claim shown false is not closed by a line of the backlog, nor by an agent's word: what closes it is the
        // owner saying the product may go out with that claim as it is. Their word reaches a claim that was looked
        // at and found false, in a contract that was agreed; never one nobody gave a verdict to. (2026-11-26: a
        // session told its owner twice that a claim shown false could be left in the backlog and the work go on.
        // The owner said to do so; `close` refused with "still owes" and nothing could close it, so the milestones
        // after it could not be built.)
        const shownFalse = contract.claims.filter((claim) => claim.status === 'refuted');
        const unshown = contract.claims.filter((claim) => claim.status === 'unproven');
        // A release is a gate, not a piece of work: a line of it shown false means it does not go out, whoever says what.
        const asItIs = accepted !== '' && contract.frozenAt !== null && contract.release === null && unshown.length === 0 && shownFalse.length > 0;
        if (owes.length > 0 && !asItIs)
          throw new EyesError(
            `contract ${id} still owes:\n${owes.map((line) => `  - ${line}`).join('\n')}${
              unshown.length > 0
                ? `\nA claim nobody gave a verdict to is not closed on anyone's word: have it shown, or recorded unchecked with what stopped the look.`
                : shownFalse.length > 0 && contract.release !== null
                  ? `\nA release does not go out over a line shown false, on anyone's word: the line is mended and shown again on the candidate, or this release is not made.`
                  : shownFalse.length > 0
                  ? `\nA claim shown false is not closed by a line of ${BACKLOG_FILE}. It is mended and looked at again; or, where its own words are what is wrong, the sz:arbiter agent sets it aside for the owner (sz-eyes contract dispute); or the owner says the product may go out with it false: sz-eyes contract close ${id} --accepted "<their words>" (it is written down as a known limit, and does not stand). Those words are the owner's alone: no agent writes them.`
                  : ''
            }`,
          );
        const also = alsoOwed(project, contract);
        if (also.length > 0) throw new EyesError(`contract ${id} is not closed yet:\n${also.map((line) => `  - ${line}`).join('\n')}${brokenDuring(project, id).length > 0 ? `\nWhat stood before and broke: fix the product so it holds again (then \`sz-eyes standing record <key> --status holds\`), or, if what was asked has changed, the arbiter records which claim this work replaces.` : ''}`);
        const gap = notLookedAt(contract);
        if (gap.most && accepted === '') {
          throw new EyesError(
            `contract ${id} was not looked at: ${gap.unseen.length} of its ${gap.of} claims are unchecked:\n${gap.unseen.map((claim) => `  - ${claim.id}: ${claim.note ?? 'no note'}`).join('\n')}\nA contract does not close on claims nobody looked at, and nothing is built on top of it. Get the product running and have them shown: what stops it from starting is the builder's to fix. If what stops it is outside the product (a download that does not arrive, a key, a device), tell the owner what it is and ask. Only when the owner says to close it as it is: --accepted "<their words>".`,
          );
        }
        const at = new Date().toISOString();
        // What was closed as it is, on the owner's word, is a known limit of the product. It is written into what
        // was noticed, so that it reaches the evidence page and the list the next work is picked from; the claim
        // itself stays on record as shown false, with its whole note, and does not stand. A notice holds 600
        // characters and six files, less than a verifier's note may: the note is cut to fit, never refused, and
        // what is kept is its end. A note says what was done and then what it showed, so what was found instead
        // comes last. (Cut from the front, the line for the claim this was made for said only what held.)
        const said = accepted.length > 120 ? `${accepted.slice(0, 119)}…` : accepted;
        const limit = (claim: Claim): string => {
          const head = `알려진 한계(거짓인 채 닫음, 주인의 말: "${said}"): ${claim.says}`;
          const room = 600 - head.length - 2;
          if (claim.note === '' || room < 20) return head;
          return `${head}: ${claim.note.length <= room ? claim.note : `…${claim.note.slice(-(room - 1))}`}`;
        };
        const limits = asItIs ? shownFalse.map((claim) => ({ text: limit(claim), evidence: claim.evidence.slice(0, 6) })) : [];
        const unseenNote = gap.most ? [{ text: `closed with ${gap.unseen.length} of ${gap.of} claims not looked at, on the owner's word: "${said}"`, evidence: [] }] : [];
        // Checked before anything is stamped: a contract that cannot be saved (more notices than it holds) is left
        // open with nothing written of it, not open beside promises already stamped as standing.
        const closed = Contract.parse({ ...contract, closedAt: at, noticed: [...contract.noticed, ...limits, ...unseenNote] });
        // Its proven claims are stamped first: a contract is never left closed with nothing to say when its
        // claims last held. From here they stand, and what it left is written where the next work is picked from.
        stampClosed(project, closed, at);
        return closed;
      });
      const left = addToBacklog(project, leftBy(closed));
      out(`closed: ${id}${left > 0 ? ` (${left} line(s) added to ${BACKLOG_FILE})` : ''}`);
      return 0;
    }
  }
  process.stderr.write(`sz-eyes: unknown command: ${argv.join(' ')}\n\n${USAGE}`);
  return 2;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err: unknown) => {
    process.stderr.write(`sz-eyes: ${err instanceof Error ? err.message : String(err)}\n`);
    // 3: the session's command sandbox stopped it, which says nothing about the product. A flow can tell it apart.
    process.exit(err instanceof SandboxError ? 3 : err instanceof EyesError ? 1 : 2);
  },
);
