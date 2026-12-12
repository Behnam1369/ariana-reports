# frozen_string_literal: true

# Renders the R3.2 fixture from dist/headless.global.js in a MiniRacer context
# created like go2's bin/report_sandbox (single-threaded V8, same timeout and
# memory limits, no attached functions, no Node globals).
# Usage: ruby scripts/mini-racer-check.rb template.json
require "json"
require "open3"
require "base64"
require "tempfile"
require "mini_racer"

MiniRacer::Platform.set_flags!(:single_threaded)
bundle = File.expand_path("../packages/core/dist/headless.global.js", __dir__)
context = MiniRacer::Context.new(timeout: 10_000, max_memory: 128_000_000)
context.eval(File.read(bundle))

render = lambda do |format|
  js = "ArianaHeadless.renderReport({ template: #{JSON.generate(File.read(ARGV.fetch(0)))}, data: {}, " \
       "params: { title: 'Sales report' }, format: '#{format}' }).then(b => ArianaHeadless.toBase64(b))"
  Base64.strict_decode64(context.eval_await(js)).b
end

pdf = render.call("pdf")
abort "pdf does not start with %PDF" unless pdf.start_with?("%PDF")

xlsx = render.call("xlsx")
abort "xlsx is not a zip" unless xlsx.start_with?("PK")
Tempfile.create(["report", ".xlsx"], binmode: true) do |file|
  file.write(xlsx)
  file.flush
  strings, status = Open3.capture2("unzip", "-p", file.path, "xl/sharedStrings.xml")
  abort "cannot read sharedStrings.xml" unless status.success?
  abort "xlsx lacks the title text" unless strings.include?("Sales report")
end
puts "mini_racer #{MiniRacer::VERSION}: pdf #{pdf.bytesize} bytes, xlsx #{xlsx.bytesize} bytes"
