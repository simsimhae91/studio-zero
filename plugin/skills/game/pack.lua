-- One pass over a figure's picture, done the same way for every figure of a game drawn in pixels:
--   clear=edge     clear a flat background from the edges inward (a picture made on one colour)
--   palette=<gpl>  take the palette the whole set shares, indexed with no dithering, index 0 transparent;
--                  then trim the empty border
--   h=<pixels>     bring it to that height by nearest neighbour (`--scale` only multiplies)
--   ms=<ms>        the step of every frame
-- `in` is a picture, or the first of numbered pictures (<name>1.png, <name>2.png, …), which open as one sprite
-- of that many frames. Every parameter comes before the script, or the script is given nothing:
--   aseprite -b --script-param in=<file> --script-param out=<file>.aseprite [--script-param …] --script tools/pack.lua
-- (Tried on Aseprite 1.3.18: `sprite:resize{ size = …, method = … }` leaves a sprite of 1 by 1, so the size is
-- changed by the command below; and indexing an opaque picture before its background is cleared maps the
-- background to a colour of the figure, which trimming then cuts into.)
local p = app.params
local pc = app.pixelColor
local sprite = app.open(p["in"])
if not sprite then error("pack.lua: cannot open in=" .. tostring(p["in"])) end

if p["clear"] == "edge" then
  if sprite.colorMode ~= ColorMode.RGB then error("pack.lua: clear=edge takes a picture before it is indexed") end
  local tolerance = tonumber(p["tolerance"]) or 32
  for _, cel in ipairs(sprite.cels) do
    local img = cel.image:clone()
    local w, h = img.width, img.height
    local ground = img:getPixel(0, 0)
    local gr, gg, gb = pc.rgbaR(ground), pc.rgbaG(ground), pc.rgbaB(ground)
    local seen, qx, qy, head = {}, {}, {}, 1
    local function reach(x, y)
      local k = y * w + x
      if seen[k] then return end
      seen[k] = true
      local v = img:getPixel(x, y)
      local dr, dg, db = pc.rgbaR(v) - gr, pc.rgbaG(v) - gg, pc.rgbaB(v) - gb
      if pc.rgbaA(v) == 0 or dr * dr + dg * dg + db * db <= tolerance * tolerance then
        qx[#qx + 1] = x
        qy[#qy + 1] = y
      end
    end
    for x = 0, w - 1 do reach(x, 0); reach(x, h - 1) end
    for y = 0, h - 1 do reach(0, y); reach(w - 1, y) end
    while head <= #qx do
      local x, y = qx[head], qy[head]
      head = head + 1
      img:drawPixel(x, y, pc.rgba(0, 0, 0, 0))
      if x > 0 then reach(x - 1, y) end
      if x < w - 1 then reach(x + 1, y) end
      if y > 0 then reach(x, y - 1) end
      if y < h - 1 then reach(x, y + 1) end
    end
    cel.image = img
  end
end

if p["palette"] then
  sprite:setPalette(Palette{ fromFile = p["palette"] })
  app.command.ChangePixelFormat{ format = "indexed", dithering = "none" }
  sprite.transparentColor = 0
  app.command.AutocropSprite()
end

local h = tonumber(p["h"])
if h and h > 0 and h ~= sprite.height then
  local w = math.max(1, math.floor(sprite.width * h / sprite.height + 0.5))
  app.command.SpriteSize{ ui = false, width = w, height = h, method = "nearest" }
end

local ms = tonumber(p["ms"])
if ms and ms > 0 then
  for _, frame in ipairs(sprite.frames) do frame.duration = ms / 1000 end
end

sprite:saveAs(p["out"] or p["in"])
print(sprite.width .. "x" .. sprite.height .. ", " .. #sprite.frames .. " frame(s), " .. (sprite.colorMode == ColorMode.INDEXED and "indexed" or "not indexed"))
